"""Read-only repository audit. Run with python -B and Django/DRF installed."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
import django
from django.conf import settings
settings.configure(
    SECRET_KEY="isolated-test-only", ROOT_URLCONF=__name__, ALLOWED_HOSTS=["testserver"],
    DATABASES={"default":{"ENGINE":"django.db.backends.sqlite3","NAME":":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes","django.contrib.auth"] +
        ["apps."+name for name in ("accounts","authentications","posts","communities","moderation","notifications","settings")],
    AUTH_USER_MODEL="accounts.User", MODERATION_AUTO_APPROVE=True, USE_TZ=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    REST_FRAMEWORK={"DEFAULT_PAGINATION_CLASS":"rest_framework.pagination.PageNumberPagination","PAGE_SIZE":20},
)
django.setup()
from django.core.management import call_command
from django.urls import path, include
from django.utils.timezone import now
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.posts.models import Post, Comment, AnonymousLetter
from apps.posts.constants import POST_CATEGORIES
from apps.notifications.models import Notification
from apps.notifications.services import create
urlpatterns=[path("api/"+name+"/",include("apps."+name+".urls")) for name in ("notifications","accounts","posts","moderation","communities")]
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
def no_delivery(event):
    assert not Notification.objects.exists(),event
    print("MISSING automatic delivery:",event)
for kind,added in [("love",True),("love",False),("love",True),("me_too",True)]:
    assert request(b,base+"react/",{"type":kind})["toggled"] is added
    assert not Notification.objects.exists()
    print(kind, "added" if added else "removed", "persisted notifications: 0")
assert request(a,base+"react/",{"type":"love"})["toggled"]
assert not Notification.objects.exists()
parent=request(a,base+"comments/create/",dict(content="Parent",is_anonymous=False))
comment_b=request(b,base+"comments/create/",dict(content="Comment",is_anonymous=True))
assert Comment.objects.get(pk=comment_b["id"]).status=="approved"
no_delivery("B comment to A")
request(a,base+"comments/create/",dict(content="A reply",parent=comment_b["id"],is_anonymous=True))
no_delivery("A reply to B")
request(b,base+"comments/create/",dict(content="Reply",parent=parent["id"],is_anonymous=True))
letter=dict(content="A private letter",is_sender_anonymous=True)
request(b,base+"letters/",letter)
request(b,base+"letters/",letter,expected=(409,))
assert AnonymousLetter.objects.count()==1
no_delivery("B reply and letter to A")
request(b,"accounts/river/stand-with/")
from unittest.mock import patch
from django.test import override_settings
with override_settings(MODERATION_AUTO_APPROVE=False), patch("apps.posts.signals.enqueue_moderation") as enqueue:
    held=request(b,base+"comments/create/",dict(content="Held comment"))
    enqueue.assert_called_once()
    assert Comment.objects.get(pk=held["id"]).status=="pending"
    a.is_staff=True
    request(a,"moderation/content/comment/"+str(held["id"])+"/status/",{"status":"approved","auto_resolve":False})
    assert Comment.objects.get(pk=held["id"]).status=="approved"
    no_delivery("staff approval")
    request(a,"moderation/content/comment/"+str(held["id"])+"/status/",{"status":"removed","auto_resolve":False})
    assert Comment.objects.get(pk=held["id"]).status=="removed"
    no_delivery("staff removal")
    a.is_staff=False
from apps.communities.models import Community, Discussion, DiscussionMessage
from datetime import timedelta
community=Community.objects.create(name="Garden",slug="garden",description="Discussion group")
for member in (a,b):
    request(member,"communities/garden/join/",{})
community.admins.add(a)
for kind,decision in (("post","approve"),("article","reject")):
    entry=request(b,"communities/garden/posts/create/",dict(kind=kind,title="Title" if kind=="article" else "",content="Community example"))
    target="communities/posts/"+str(entry["id"])+"/"
    request(a,target+decision+"/",{"reason":"Review"})
    if decision=="approve":
        comment=request(a,target+"comments/create/",{"content":"Parent"})
        request(b,target+"comments/create/",{"content":"Reply","parent":comment["id"]})
no_delivery("community decisions and comments")
thread=Discussion.objects.create(community=community,admin=a,title="Conversation",close_at=now()+timedelta(hours=1),status="open")
for member in (a,b):
    request(member,f"communities/discussions/{thread.pk}/messages/create/",{"content":"Example","is_anonymous":True})
assert DiscussionMessage.objects.filter(discussion=thread).count()==2
no_delivery("discussion message")
print("PASS no notifications generated by endpoints or manual approval")

def inbox(user, count):
    assert request(user,"notifications/unread-count/",method="get")=={"count":count}
    rows=request(user,"notifications/",method="get")["results"]
    assert sum(not r["is_read"] for r in rows)==count
    return rows

assert not inbox(a,0) and not inbox(b,0)
prefs={k:False for k in ("email_comments","email_letters","email_digest","push_comments","push_letters")}
assert request(a,"notifications/preferences/",prefs,"patch")==prefs
assert request(a,"notifications/preferences/",method="get")==prefs
assert create.notify_reaction(post=post,reactor=a,reaction_type="love") is None
assert create.notify_comment(post=post,comment=Comment.objects.get(content="Parent")) is None
for kind in ("love","me_too"):
    create.notify_reaction(post=post,reactor=b,reaction_type=kind)
create.notify_comment(post=post,comment=Comment.objects.get(content="Comment"))
create.notify_reply(parent_comment=Comment.objects.get(content="Parent"),reply=Comment.objects.get(content="Reply"))
create.notify_letter(post=post,letter=AnonymousLetter.objects.get())
rows=inbox(a,5)
assert not inbox(b,0)
print([(r["masked_title"],r["actor_info"]["type"]) for r in rows])
assert rows[0]["actor_info"]["type"]=="anonymous"
assert rows[1]["actor_info"]["type"]=="public"
assert rows[2]["actor_info"]["type"]=="public"
if "--json" in sys.argv:
    import json
    print("FIXTURE "+json.dumps(rows,default=str))
assert set(rows[0])=={"id","type","masked_title","body","link","actor_info","target_is_anonymous","is_read","created_at"}
assert isinstance(rows[0]["id"],int)
assert rows[0]["masked_title"]=="You Someone a Someone Someone"
create.notify_reply(parent_comment=Comment.objects.get(pk=comment_b["id"]),reply=Comment.objects.get(content="A reply"))
reply=inbox(b,1)[0]
assert reply["actor_info"]["username"]==a.username
assert request(b,"notifications/read-all/",{})=={"marked_read":1}
print("PASS direct reply goes to B but discloses anonymous A")
n=rows[0]["id"]
request(b,f"notifications/{n}/read/",{},expected=(404,))
request(a,f"notifications/{n}/read/",{})
inbox(a,4)
request(a,f"notifications/{n}/",method="delete")
assert request(a,"notifications/read-all/",{})=={"marked_read":4}
assert len(inbox(a,0))==4
create.notify_moderation_action(user=a,title="Review")
create.notify_system(user=a,title="System")
inbox(a,2)
create.notify_system(user=a,title="System")
inbox(a,3)
print("PASS duplicate helper invocation inserts another row")
message=DiscussionMessage.objects.get(author=b)
create.notify_discussion_message(discussion=thread,message=message,participant=a)
assert inbox(a,4)[0]["actor_info"]["type"]=="anonymous"
assert create.notify_discussion_message(discussion=thread,message=message,participant=b) is None
from django.contrib.auth.signals import user_logged_in
from django.test import RequestFactory
from apps.settings.models import UserSettings
UserSettings.objects.filter(user=b).update(login_alerts=True)
user_logged_in.send(sender=User,request=RequestFactory().get("/",REMOTE_ADDR="192.0.2.1"),user=b)
assert b.last_login_ip=="192.0.2.1"
assert len(inbox(b,0))==1
print("PASS signal order reproduces prior IP overwrite")
print("PASS isolated Django interaction audit and direct helper controls",django.get_version())
