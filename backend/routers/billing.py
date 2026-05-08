from fastapi import APIRouter, HTTPException, Depends, Request
from deps import get_supabase, get_current_user, get_user_profile
import stripe
import os

router = APIRouter()
stripe.api_key = os.getenv("STRIPE_SECRET_KEY")
WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET", "")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")

# 在 Stripe Dashboard 创建 Product 后，把 Price ID 填到这里
PRICE_IDS = {
    "pro":  "price_pro_placeholder",    # ¥59/月
    "team": "price_team_placeholder",   # ¥199/月
}

PLAN_NAMES = {v: k for k, v in PRICE_IDS.items()}

@router.post("/create-checkout")
def create_checkout(body: dict, user=Depends(get_current_user), profile=Depends(get_user_profile)):
    plan = body.get("plan")
    if plan not in PRICE_IDS:
        raise HTTPException(status_code=400, detail="无效的计划")

    sb = get_supabase()
    customer_id = profile.get("stripe_customer_id")

    if not customer_id:
        customer = stripe.Customer.create(email=user.email, metadata={"user_id": user.id})
        customer_id = customer.id
        sb.table("user_profiles").update({"stripe_customer_id": customer_id}).eq("id", user.id).execute()

    session = stripe.checkout.Session.create(
        customer=customer_id,
        payment_method_types=["card"],
        line_items=[{"price": PRICE_IDS[plan], "quantity": 1}],
        mode="subscription",
        success_url=f"{FRONTEND_URL}/dashboard?upgraded=1",
        cancel_url=f"{FRONTEND_URL}/pricing",
        metadata={"user_id": user.id, "plan": plan}
    )
    return {"checkout_url": session.url}

@router.post("/cancel")
def cancel_subscription(user=Depends(get_current_user), profile=Depends(get_user_profile)):
    sub_id = profile.get("stripe_subscription_id")
    if not sub_id:
        raise HTTPException(status_code=400, detail="没有活跃订阅")
    stripe.Subscription.modify(sub_id, cancel_at_period_end=True)
    return {"message": "订阅将在当前周期结束后取消"}

@router.get("/portal")
def customer_portal(user=Depends(get_current_user), profile=Depends(get_user_profile)):
    customer_id = profile.get("stripe_customer_id")
    if not customer_id:
        raise HTTPException(status_code=400, detail="未找到客户信息")
    session = stripe.billing_portal.Session.create(
        customer=customer_id,
        return_url=f"{FRONTEND_URL}/dashboard"
    )
    return {"url": session.url}

@router.post("/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")

    try:
        event = stripe.Webhook.construct_event(payload, sig, WEBHOOK_SECRET)
    except Exception:
        raise HTTPException(status_code=400, detail="Webhook 签名验证失败")

    sb = get_supabase()

    if event["type"] == "checkout.session.completed":
        session = event["data"]["object"]
        user_id = session["metadata"].get("user_id")
        plan = session["metadata"].get("plan", "pro")
        sub_id = session.get("subscription")
        if user_id:
            sb.table("user_profiles").update({
                "plan": plan,
                "stripe_subscription_id": sub_id,
                "questions_used": 0
            }).eq("id", user_id).execute()

    elif event["type"] in ("customer.subscription.deleted", "customer.subscription.updated"):
        sub = event["data"]["object"]
        customer_id = sub.get("customer")
        status = sub.get("status")
        profile_res = sb.table("user_profiles").select("id").eq("stripe_customer_id", customer_id).execute()
        if profile_res.data:
            uid = profile_res.data[0]["id"]
            if status in ("canceled", "unpaid", "past_due"):
                sb.table("user_profiles").update({"plan": "free"}).eq("id", uid).execute()

    return {"received": True}
