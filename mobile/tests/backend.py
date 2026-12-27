"""Run from mobile with python -B tests/backend.py. Never loads deployment settings."""
import sys, secrets, logging
from pathlib import Path
from unittest.mock import patch
sys.dont_write_bytecode = True
sys.path[:0] = [str(Path(".audit-python").resolve()), str(Path("../backend").resolve())]
import django
from django.conf import settings
logging.disable(logging.CRITICAL)
names = ("accounts", "authentications", "posts", "communities", "moderation", "notifications", "settings")
settings.configure(
    SECRET_KEY=secrets.token_hex(40), ROOT_URLCONF=__name__, ALLOWED_HOSTS=["testserver"],
    DATABASES={"default":{"ENGINE":"django.db.backends.sqlite3","NAME":":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes","django.contrib.auth","rest_framework_simplejwt.token_blacklist"] + ["apps."+name for name in names],
    AUTH_USER_MODEL="accounts.User", MODERATION_AUTO_APPROVE=True, USE_TZ=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    SIMPLE_JWT={"ROTATE_REFRESH_TOKENS":True,"BLACKLIST_AFTER_ROTATION":True,"AUTH_HEADER_TYPES":("Bearer",)},
    REST_FRAMEWORK={"DEFAULT_AUTHENTICATION_CLASSES":["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PAGINATION_CLASS":"rest_framework.pagination.PageNumberPagination","PAGE_SIZE":2},
)
django.setup()
from django.core.management import call_command
from django.urls import path,include
from rest_framework.test import APIClient
from django.utils.timezone import now
from apps.accounts.models import User
from apps.authentications import views
from apps.authentications.models import EmailVerificationToken,PasswordResetToken
from apps.posts.models import Post
from apps.posts.constants import POST_CATEGORIES
urlpatterns=[path("api/"+("auth" if n=="authentications" else n)+"/",include("apps."+n+".urls")) for n in names]
call_command("migrate",verbosity=0,run_syncdb=True)
for name in ("send_verification_email","send_welcome_email","send_password_reset_email"):
    patch.object(views,name).start()
patch("requests.sessions.Session.request",side_effect=RuntimeError("External delivery disabled")).start()
def request(path,body=None,access=None,expected=(200,201,204)):
    client=APIClient(raise_request_exception=False)
    if access: client.credentials(HTTP_AUTHORIZATION="Bearer "+access)
    response=client.get("/api/"+path) if body is None else client.post("/api/"+path,body,format="json")
    if expected is None: return response.status_code
    assert response.status_code in expected,(path,response.status_code)
    return response.data
password="Ax9!"+secrets.token_hex(12)
login=dict(email="tester@example.invalid",password=password)
pair=request("auth/register/",dict(**login,username="tester",full_name="Test Viewer",password_confirm=password))
access=pair["access"]
assert pair['email_verification_required']
for endpoint in ("accounts/me/","posts/","accounts/me/stand-with/"):
    request(endpoint,access=access,expected=(403,))
request("auth/email/resend/",{},access)
code=EmailVerificationToken.objects.filter(used_at__isnull=True).latest("pk").token
request("auth/email/verify/",{"token":code})
assert request("accounts/me/",access=access)["is_email_verified"]
print("PASS registration, unverified denials, resend and cross-client verification")
pair=request("auth/login/",login)
access=pair["access"]
first=request("auth/refresh/",{"refresh":pair["refresh"]})
second=request("auth/refresh/",{"refresh":first["refresh"]},expected=None)
print("Second rotation status",second)
author=User.objects.create(username="river",email="river@example.invalid",email_verified_at=now())
for i in range(4):
    Post.objects.create(author=author,content="Isolated feed entry "+str(i),status="approved",category=POST_CATEGORIES[0][0],intent="advice",is_anonymous=i%2==1)
def get(url):return request(url,access=access)
for tab in ("for_you","latest","recommended","most_discussed"):
    data=get("posts/?tab="+tab+"&page=1")
    assert data["next"] and len(data["results"])==2
    assert len(get("posts/?tab="+tab+"&page=2")["results"])==2
rows=get("posts/")["results"]
anon=next(row for row in rows if row["is_anonymous"])["author_info"]
assert anon["type"]=="anonymous" and not anon["username"] and not anon["avatar_url"]
base="posts/"+str(next(row for row in rows if not row["is_anonymous"])["id"])+"/"
detail=request(base,access=access,expected=None)
print("Post detail HTTP",detail)
for kind in ("love","me_too"):
    for enabled in (True,False):
        assert request(base+"react/",{"type":kind},access)["toggled"] is enabled
        assert (kind in next(row for row in get("posts/")["results"] if str(row["id"]) in base)["reactions"]["mine"]) is enabled
for enabled in (True,False):
    assert request(base+"save/",{},access)["saved"] is enabled
    assert request("accounts/river/stand-with/",{},access)["standing_with"] is enabled
    assert bool(get("accounts/me/stand-with/")["count"]) is enabled
request(base+"letters/",{"content":"Take care","is_sender_anonymous":True},access)
print("PASS four feeds, pagination, anonymity, reactions, save, Stand With and letter")
from django.db import transaction
from django.urls import resolve
from uuid import UUID
from apps.posts.serializers import PostCreateSerializer
from rest_framework_simplejwt.tokens import RefreshToken
with transaction.atomic():
    UUID(str(get("accounts/me/")["id"]))
    assert set(PostCreateSerializer().fields)=={"content","category","intent","allow_comments","is_anonymous"}
    draft=dict(content="Test post",intent="talk",category="family",allow_comments=True,is_anonymous=True)
    request("posts/create/",dict(draft,content="a"*2001),access,(400,))
    mine=request("posts/create/",draft,access)
    assert mine["is_mine"] and mine["author_info"]["username"] is None
    assert str(get("posts/mine/")["results"][0]["id"])==str(mine["id"])
    own="posts/"+str(mine["id"])+"/"
    request(own+"letters/",dict(content="Test",is_sender_anonymous=True),access,(400,))
    comment=request(own+"comments/create/",dict(content="Thoughts",is_anonymous=True),access)
    assert comment["is_op"] and comment["can_reply"] and get(own+"comments/")["count"]==1
    reply=request(own+"comments/create/",dict(content="Thanks",is_anonymous=True,parent=str(comment["id"])),access)
    assert not reply["can_reply"] and get("posts/comments/"+str(comment["id"])+"/replies/")["count"]==1
    request(own+"comments/create/",dict(content="Nested",parent=str(reply["id"])),access,(400,))
    closed=request("posts/create/",dict(draft,allow_comments=False),access)
    request("posts/"+str(closed["id"])+"/comments/create/",dict(content="Closed"),access,(403,))
    peer=str(RefreshToken.for_user(author).access_token)
    letter=request("posts/letters/inbox/",access=peer)["results"][0]
    assert letter["sender_info"]["username"] is None
    read="posts/letters/"+str(letter["id"])+"/read/"
    request(read,{},access,(404,))
    assert request(read,{},peer)["is_read"]
    print("PASS text post, mine, comments, one-level replies, disabled comments and private inbox")
    comp=request("accounts/river/companion/",{},access)
    print("Companion response fields", sorted(comp.keys()))
    assert type(comp["id"]) is int
    cancel="accounts/companions/"+str(comp["id"])+"/cancel/"
    cancel_status=request(cancel,{},access,None)
    print("Cancel route",resolve("/api/"+cancel).func.cls.__name__,cancel_status)
    client=APIClient(raise_request_exception=False)
    client.credentials(HTTP_AUTHORIZATION="Bearer "+access)
    delete_status=client.delete("/api/"+own).status_code
    print("Owner DELETE HTTP",delete_status)
    transaction.set_rollback(True)
other=request("auth/login/",login)
request("auth/logout/",{"refresh":pair["refresh"]},access)
request("auth/refresh/",{"refresh":other["refresh"]})
print("PASS independent login still refreshes after logout")
request("auth/refresh/",{"refresh":pair["refresh"]},expected=(401,))
before_reset=request("auth/login/",login)
request("auth/password/reset/",{"email":login["email"]})
new="Bx7!"+secrets.token_hex(12)
request("auth/password/reset/confirm/",dict(token=PasswordResetToken.objects.get().token,new_password=new,new_password_confirm=new))
after_reset=request("auth/refresh/",{"refresh":before_reset["refresh"]},expected=None)
print("Pre-reset refresh after reset",after_reset)
fresh=request("auth/login/",dict(email=login["email"],password=new))
with transaction.atomic():
    User.objects.filter(username="tester").update(is_active=False)
    inactive_access=request("accounts/me/",access=fresh["access"],expected=None)
    inactive_refresh=request("auth/refresh/",{"refresh":fresh["refresh"]},expected=None)
    print("Inactive access and refresh",inactive_access,inactive_refresh)
    transaction.set_rollback(True)
print("PASS logout, revocation, recovery and new password login")
# Optional in-process bridge for Playwright. No port, cookies or external API.
if "--browser" in sys.argv:
    import json
    from rest_framework.renderers import JSONRenderer
    viewer=User.objects.get(username="tester")
    viewer.set_password(input())
    viewer.save()
    print("READY",flush=True)
    for line in sys.stdin:
        item=json.loads(line)
        if item.get("letter"):
            own_post=Post.objects.get(author=viewer)
            request("posts/"+str(own_post.id)+"/letters/",dict(content="A private note",is_sender_anonymous=True),str(RefreshToken.for_user(author).access_token))
            print("delivered",flush=True)
            continue
        if item.get("verify"):
            token=EmailVerificationToken.objects.filter(used_at__isnull=True).latest("pk").token
            request("auth/email/verify/",{"token":token})
            print("verified",flush=True)
            continue
        client=APIClient(raise_request_exception=False)
        result=client.generic(item["method"],item["path"],data=item["data"],content_type="application/json",HTTP_AUTHORIZATION=item["auth"])
        print(json.dumps([result.status_code,JSONRenderer().render(getattr(result,"data",{})).decode()]),flush=True)
    sys.exit()
checks={"second rotation":(second,200),"post detail":(detail,200),"owner deletion":(delete_status,204),
        "companion cancellation":(cancel_status,204),"password reset revocation":(after_reset,401),
        "inactive account access":(inactive_access,401),"inactive account refresh":(inactive_refresh,401)}
failed=[name for name,(observed,expected) in checks.items() if observed!=expected]
if failed:
    raise SystemExit("FAIL "+", ".join(failed))
