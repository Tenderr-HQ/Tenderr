"""Read-only repository audit. Run with python -B and Django/DRF installed."""
import sys
from datetime import timedelta
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
import django
from django.conf import settings
settings.configure(
    SECRET_KEY="isolated-test-only-and-never-used-outside-memory", ROOT_URLCONF=__name__, ALLOWED_HOSTS=["testserver"],
    DATABASES={"default":{"ENGINE":"django.db.backends.sqlite3","NAME":":memory:"}},
    INSTALLED_APPS=["django.contrib.sessions","django.contrib.contenttypes","django.contrib.auth","rest_framework_simplejwt.token_blacklist"] +
        ["apps."+name for name in ("accounts","authentications","posts","communities","moderation","notifications","settings")],
    SIMPLE_JWT={"ACCESS_TOKEN_LIFETIME":timedelta(minutes=30),"ROTATE_REFRESH_TOKENS":True,"BLACKLIST_AFTER_ROTATION":True},
    AUTH_USER_MODEL="accounts.User", MODERATION_AUTO_APPROVE=True, USE_TZ=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    REST_FRAMEWORK={"DEFAULT_AUTHENTICATION_CLASSES":["rest_framework_simplejwt.authentication.JWTAuthentication"],
                    "DEFAULT_THROTTLE_RATES":{key:"1000/hour" for key in ("auth_refresh","auth_me","read","notification_poll","password_reset")},
                    "DEFAULT_PAGINATION_CLASS":"rest_framework.pagination.PageNumberPagination","PAGE_SIZE":20},
)
django.setup()
from django.core.management import call_command
from django.urls import path, include
from django.utils.timezone import now
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.posts.models import Post
from apps.posts.constants import POST_CATEGORIES
urlpatterns=[path("api/auth/", include("apps.authentications.urls"))]+[path("api/"+name+"/",include("apps."+name+".urls")) for name in ("notifications","accounts","posts","moderation","communities","settings")]
call_command("migrate",verbosity=0,run_syncdb=True)
a,b=[User.objects.create(username=n,email=n+"@example.invalid",email_verified_at=now()) for n in ("river","forest")]
client=APIClient()
def request(user, url, data=None, method="post", expected=(200,201,204)):
    client.force_authenticate(user=user)
    r=getattr(client,method)("/api/"+url,data,format="json")
    assert r.status_code in expected,(url,r.status_code,r.data)
    return r.data

request(a,"posts/create/",dict(content="A test post",category=POST_CATEGORIES[0][0],intent="advice",is_anonymous=False,allow_comments=True))
post=Post.objects.get()
assert post.status=="approved"
base=f"posts/{post.pk}/"

if "--acceptance" in sys.argv:
    from acceptance_contract import verify
    verify(a,b,post,client)
    sys.exit(0)

if "--feed" in sys.argv:
    from feed_contract import verify
    verify(a, b, post, client)
    sys.exit(0)

if "--private" in sys.argv:
    from private_profile_contract import verify
    verify(a, b, client, request)
    sys.exit(0)

if "--profile" in sys.argv:
    from profile_contract import verify
    verify(a, b, client, request)
    sys.exit(0)

if "--settings" in sys.argv:
    from settings_contract import verify
    verify(a,b,post,client,request)
    sys.exit(0)

def masked(info):
    assert info["type"] == "anonymous" and not info.get("username") and not info.get("avatar_url") and not info.get("clickable")

request(b,base+"react/",{"type":"love"})
parent=request(a,base+"comments/create/",dict(content="Parent",is_anonymous=False))
for extra in [{},{"parent":parent["id"]}]:
    item=request(b,base+"comments/create/",dict(content="Private",is_anonymous=True,**extra))
    masked(item["author_info"])
for path in [base+"comments/", "posts/comments/"+str(parent["id"])+"/replies/"]:
    items=request(a,path,method="get")["results"]
    masked(next(row for row in items if row["is_anonymous"])["author_info"])
print("PASS anonymous comments and replies")
letter=dict(content="A private letter",is_sender_anonymous=True)
request(b,base+"letters/",letter)
request(b,base+"letters/",letter,expected=(409,))
masked(request(a,"posts/letters/inbox/",method="get")["results"][0]["sender_info"])
rows=request(a,"notifications/",method="get")["results"]
print([(row["type"],row["target_is_anonymous"]) for row in rows])
for row in rows:
    if row["type"] in ("comment","letter"):
        masked(row["actor_info"])
assert sum(row["type"]=="comment" for row in rows)==2
assert {"letter","reaction"} <= {row["type"] for row in rows}
print("PASS notification actors and duplicate letter rejection")
from apps.accounts.models import Companion
request(a,"accounts/forest/companion/")
link=Companion.objects.get()
failures=[]
def check(label, actual, expected):
    print(label,actual)
    if actual != expected:
        failures.append(label)

client.raise_request_exception=False
for user,method,url in [(a,"post",f"accounts/companions/{link.pk}/cancel/"),(b,"get",base),(a,"delete",base)]:
    client.force_authenticate(user=user)
    response=getattr(client,method)("/api/"+url)
    check(method+" "+url,response.status_code,200 if method=="get" else 204)

from apps.authentications.models import PasswordResetToken
from rest_framework_simplejwt.tokens import RefreshToken
from secrets import token_hex

def renew(value):
    return APIClient().post("/api/auth/refresh/", {"refresh":value}, format="json")

original=str(RefreshToken.for_user(a))
rotated=renew(original)
check("rotation",rotated.status_code,200)
check("replacement and original replay",(renew(rotated.data["refresh"]).status_code,renew(original).status_code),(200,401))
before=str(RefreshToken.for_user(a))
reset=PasswordResetToken.objects.create(user=a,token=token_hex(32),expires_at=now()+timedelta(hours=1))
password=token_hex(16)+"B2!"
request(None,"auth/password/reset/confirm/",dict(token=reset.token,new_password=password,new_password_confirm=password))
check("refresh after reset",renew(before).status_code,401)
before=str(RefreshToken.for_user(b))
request(b,"accounts/me/deactivate/",{})
check("refresh after deactivation",renew(before).status_code,401)
assert not failures, failures
