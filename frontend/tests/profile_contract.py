"""Run through current-contract.py --profile with the sibling Django source."""
from datetime import timedelta
from django.utils.timezone import now
from apps.accounts.models import Block
from apps.posts.models import Post
from apps.posts.constants import POST_CATEGORIES


def verify(a, b, client, request):
    def create(author, content, **kwargs):
        return Post.objects.create(author=author, content=content, category=POST_CATEGORIES[0][0],
                                   intent="advice", is_anonymous=kwargs.pop("is_anonymous", False), status=kwargs.pop("status", "approved"), **kwargs)

    old = create(b, "Older public")
    Post.objects.filter(pk=old.pk).update(created_at=now() - timedelta(days=30))
    for i in range(21):
        create(a, f"Other {i}")
    recent = create(b, "Recent public")
    create(b, "Anonymous", is_anonymous=True)
    create(b, "Pending", status="pending")
    create(b, "Removed", status="removed", is_removed=True)
    create(b, "Soft deleted", is_removed=True)

    def get(path):
        return request(a, path, method="get")

    assert get("accounts/profile/forest/")["is_private"] is False
    client.raise_request_exception = False
    response = client.get("/api/accounts/profile/forest/posts/?page=1")
    print("Profile posts", response.status_code, response.get("Content-Type"))
    assert response.status_code == 404
    latest = get("posts/?tab=latest&page=1")["results"]
    assert all(row["id"] != str(old.pk) for row in latest)
    first = get("posts/?tab=for_you&page=1")
    assert first["next"] and all(row["id"] != str(old.pk) for row in first["results"])
    rows = first["results"] + get("posts/?tab=for_you&page=2")["results"]
    matches = [row for row in rows if row["author_info"]["username"] == "forest"]
    print("Named feed rows", [row["content"] for row in matches])
    assert [row["content"] for row in matches] == ["Soft deleted", "Recent public", "Older public"]
    assert "is_removed" not in matches[0]
    masked = next(row for row in rows if row["content"] == "Anonymous")
    assert masked["is_anonymous"] and masked["author_info"]["type"] == "anonymous"
    assert not masked["author_info"]["username"] and not masked["author_info"]["clickable"]
    assert not any(row["content"] in ("Pending", "Removed") for row in rows)
    detail = client.get(f"/api/posts/{recent.pk}/")
    print("Post detail", detail.status_code, detail.exc_info and str(detail.exc_info[1]))
    assert detail.status_code == 500 and isinstance(detail.exc_info[1], NameError)
    b.is_profile_private = True
    b.save()
    private = client.get("/api/accounts/profile/forest/")
    print("Private profile", private.status_code)
    assert private.status_code == 403 or private.data["is_private"]
    b.is_profile_private = False
    b.save()
    for blocker, blocked in [(a, b), (b, a)]:
        block = Block.objects.create(blocker=blocker, blocked=blocked)
        assert not any(row["author_info"]["username"] == "forest" for row in get("posts/")["results"])
        block.delete()
    print("PASS reproduced missing history, anonymous masking, deletion risk, private and block checks")
