"""Isolated privacy checks via current-contract.py --private."""
from django.db import connection
from django.utils.timezone import now
from apps.accounts.models import Block, Companion, StandWith, User


def verify(public, owner, client, request):
    visitor, peer, supporter = [
        User.objects.create(username=name, email=name+"@example.invalid", email_verified_at=now())
        for name in ("visitor", "peer", "supporter")
    ]
    Companion.objects.create(initiator=peer, recipient=owner, status="accepted")
    StandWith.objects.create(stander=supporter, target=owner)
    owner.bio = "Private biography"
    owner.save()
    path = "/api/accounts/profile/forest/"
    client.raise_request_exception = False
    # SQLite has no pg_trgm. Only ranking is stubbed, Django still filters.
    connection.connection.create_function("SIMILARITY", 2, lambda a, b: 0.5)
    for private in (False, True, False):
        request(owner, "settings/privacy/", {"is_profile_private":private}, method="patch")
        owner.refresh_from_db()
        assert owner.is_profile_private == private
        print("private", private)
        for viewer in (visitor, peer, supporter, None, owner):
            client.force_authenticate(user=viewer)
            result = client.get(path)
            print(getattr(viewer, "username", "guest"), result.status_code)
            if viewer is None:
                assert result.status_code == 401
                continue
            if private and viewer != owner:
                assert result.status_code in (401, 403, 404) and b"Private biography" not in result.content
                posts = client.get(path+"posts/")
                assert posts.status_code == 200 and posts.data["results"] == []
            else:
                assert result.status_code == 200 and result.data["bio"] == owner.bio
        client.force_authenticate(user=visitor)
        assert client.get(f"/api/accounts/profile/{public.username}/").status_code == 200
        assert client.get("/api/accounts/profile/missing/").status_code == 404
        for url in ("accounts/search/?q=forest", "posts/explore/search/?q=forest", "posts/explore/users/"):
            result = client.get("/api/"+url)
            print(url, result.status_code, result.exc_info and str(result.exc_info[1])[:90])
            assert result.status_code == 200
            rows = result.data.get("users", result.data)
            if isinstance(rows, dict):
                rows = rows["results"]
            assert ("forest" in [row["username"] for row in rows]) == (not private)
        if private:
            for viewer, route, field in ((peer,"companions","peer"), (supporter,"stand-with","target")):
                client.force_authenticate(user=viewer)
                result = client.get("/api/accounts/me/"+route+"/")
                assert result.status_code == 200 and result.data["results"][0][field]["is_private"]
                print(route, result.status_code, "private bio exposed", b"Private biography" in result.content)
            block = Block.objects.create(blocker=visitor, blocked=owner)
            client.force_authenticate(user=visitor)
            result = client.get("/api/accounts/blocks/")
            assert result.status_code == 200
            print("blocks", result.status_code, "private bio exposed", b"Private biography" in result.content)
            block.delete()
