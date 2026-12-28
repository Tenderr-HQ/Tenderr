"""Status-only diagnostics against a disposable in-memory database."""
from datetime import timedelta
from secrets import token_hex
from django.db import connection
from django.utils.timezone import now
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from apps.accounts.models import UserSession, Companion, User, Block, StandWith
from apps.authentications.models import PasswordResetToken
from apps.posts.models import Comment, Post
from apps.communities.models import Community, CommunityPost, CommunityPostComment


def verify(a, b, post, client):
    client.raise_request_exception = False
    connection.connection.create_function("SIMILARITY", 2, lambda x, y: 0.5)
    def probe(user, method, url, body=None):
        client.force_authenticate(user=user)
        result = getattr(client, method)("/api/"+url, body, format="json")
        print(method, url.split("?")[0], result.status_code,
              str(result.exc_info[1])[:115] if result.exc_info and result.exc_info[0] in (AssertionError,AttributeError,NameError,ImportError,ModuleNotFoundError,TypeError) else "")
        return getattr(result, "data", None) or {}

    other = User.objects.create(username="other",email="other@example.invalid",email_verified_at=now())
    probe(b,"post","moderation/reports/",dict(content_type="post",object_id=str(post.pk),reason="spam",details="Fixture"))
    probe(a,"post","settings/data-storage/export/")
    link = Companion.objects.create(initiator=a, recipient=b, status="pending")
    probe(a,"post",f"accounts/companions/{link.pk}/cancel/")
    link.delete()
    b.is_profile_private = True
    b.bio = "fixture"
    b.save()
    Companion.objects.create(initiator=b,recipient=a,status="pending")
    Companion.objects.create(initiator=other,recipient=b,status="accepted")
    StandWith.objects.create(stander=a,target=b)
    for viewer, route, field in [(a,"me/companions/pending","peer"),(other,"me/companions","peer"),
                                 (a,"me/stand-with","target"),(a,"blocks","blocked")]:
        if route == "blocks":
            Block.objects.create(blocker=a,blocked=b)
        rows = probe(viewer,"get","accounts/"+route+"/").get("results",[])
        print("rows",len(rows),"bios",["null" if row.get(field,{}).get("bio","missing") is None else "present or missing" for row in rows])
    Block.objects.all().delete()
    Post.objects.create(author=b,content="private",is_anonymous=False,status="approved",intent=post.intent,category=post.category)
    for viewer in (a,b,other,None):
        probe(viewer,"get","accounts/profile/forest/")
        print("private posts count",probe(viewer,"get","accounts/profile/forest/posts/").get("count"))
    block=Block.objects.create(blocker=b,blocked=a)
    print("blocked posts count",probe(b,"get","accounts/profile/river/posts/").get("count"))
    block.delete()
    parent = Comment.objects.create(post=post,author=b,content="parent",status="approved")
    def reply():
        return Comment.objects.create(post=post,author=b,parent=parent,content="reply",status="approved")
    child = reply()
    for viewer in (other,b):
        probe(viewer,"delete",f"posts/comments/{child.pk}/")
    staff = User.objects.create(username="mod",email="mod@example.invalid",is_staff=True,email_verified_at=now())
    staff_target = reply()
    probe(staff,"delete",f"posts/comments/{staff_target.pk}/")
    child = reply()
    probe(a,"delete",f"posts/comments/{parent.pk}/")
    child.refresh_from_db()
    assert child.is_removed
    print("cascade",child.is_removed)
    community = Community.objects.create(name="Fixture",slug="fixture")
    cp = CommunityPost.objects.create(community=community,author=a,content="fixture")
    top = CommunityPostComment.objects.create(post=cp,author=b,content="top")
    nested = CommunityPostComment.objects.create(post=cp,author=b,parent=top,content="nested")
    for row in (nested,top):
        for suffix in ("","delete/"):
            probe(b,"delete",f"communities/posts/comments/{row.pk}/"+suffix)
    probe(b,"post",f"posts/{post.pk}/save/")
    probe(b,"get",f"posts/{post.pk}/")
    probe(b,"delete",f"posts/{post.pk}/")
    probe(a,"delete",f"posts/{post.pk}/")
    post.refresh_from_db()
    print("soft deleted",post.is_removed)
    probe(a,"get",f"posts/{post.pk}/")
    for url in ("posts/?tab=for_you","posts/explore/","posts/explore/search/?q=test","posts/saved/","accounts/profile/river/posts/","posts/mine/"):
        data = probe(a if "mine" in url else b,"get",url)
        print("contains deleted", str(post.pk) in str(data), "fields", sorted(data["results"][0]) if "mine" in url and data.get("results") else "")
    for i in range(23):
        row = Post.objects.create(author=a,content="old",is_anonymous=False,status="approved",intent=post.intent,category=post.category)
        Post.objects.filter(pk=row.pk).update(created_at=now()-timedelta(days=10+i))
    path = "accounts/profile/river/posts/"
    rows = sum((probe(b,"get",path+"?page="+str(i)).get("results",[]) for i in (1,2)),[])
    dates = [r["created_at"] for r in rows]
    assert dates == sorted(dates,reverse=True) and len(rows) == len({r["id"] for r in rows}) == 23
    print("PASS history 23 distinct newest first")
    def jwt(method,url,access=None,body=None):
        http = APIClient(raise_request_exception=False)
        if access:
            http.credentials(HTTP_AUTHORIZATION="Bearer "+access)
        result = getattr(http,method)("/api/"+url,body,format="json")
        print(url,result.status_code,str(result.exc_info[1])[:115] if result.exc_info and result.exc_info[0] in (AssertionError,AttributeError,NameError,ImportError,ModuleNotFoundError,TypeError) else "")
        return result
    def refresh(token):
        from rest_framework_simplejwt.exceptions import TokenError
        try:
            RefreshToken(str(token))
            print("pre-request refresh validation accepted")
        except TokenError:
            print("pre-request refresh validation rejected")
        return jwt("post","auth/refresh/",body={"refresh":str(token)})
    def after(label,token,access):
        print(label,"old access then refresh")
        jwt("get","accounts/me/",access)
        refresh(token)
    token = RefreshToken.for_user(a)
    access_sample = token.access_token
    print("issued access lifetime in seconds",access_sample["exp"]-access_sample["iat"])
    for _ in range(5):
        result = refresh(token)
        refresh(token)
        if result.status_code != 200 or not result.data.get("refresh"):
            break
        token = result.data["refresh"]
    token = RefreshToken.for_user(a)
    access = str(token.access_token)
    session = UserSession.objects.create(user=a,refresh_jti=token["jti"])
    probe(a,"get","accounts/me/sessions/")
    for viewer in (b,a):
        probe(viewer,"delete",f"accounts/me/sessions/{session.pk}/")
    session.refresh_from_db()
    print("ended flag", bool(session.ended_at), "active flag", session.is_active)
    after("individual",token,access)
    token, sibling = RefreshToken.for_user(a), RefreshToken.for_user(a)
    jwt("post","auth/logout/",str(token.access_token),{"refresh":str(token)})
    print("single then sibling")
    refresh(token)
    refresh(sibling)
    tokens=[RefreshToken.for_user(a) for _ in range(2)]
    access=str(tokens[0].access_token)
    jwt("post","auth/logout-all/",access,{})
    after("all",tokens[0],access)
    refresh(tokens[1])
    token=RefreshToken.for_user(a)
    access=str(token.access_token)
    reset=PasswordResetToken.objects.create(user=a,token=token_hex(32),expires_at=now()+timedelta(hours=1))
    password=token_hex(16)+"B2!"
    probe(None,"post","auth/password/reset/confirm/",dict(token=reset.token,new_password=password,new_password_confirm=password))
    after("reset",token,access)
    token=RefreshToken.for_user(b)
    access=str(token.access_token)
    probe(b,"post","accounts/me/deactivate/",{})
    after("deactivate",token,access)
