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
    create(b, "Flagged", status="flagged")
    create(b, "Removed", status="removed", is_removed=True)
    create(b, "Soft deleted", is_removed=True)

    def get(path):
        return request(a, path, method="get")

    assert get("accounts/profile/forest/")["is_private"] is False
    client.raise_request_exception = False
    response = client.get("/api/accounts/profile/forest/posts/?page=1")
    print("Profile posts", response.status_code, response.get("Content-Type"))
    assert response.status_code == 200
    assert [row["content"] for row in response.data["results"]] == ["Recent public", "Older public"]
    request(a, f"posts/{recent.pk}/save/")
    request(a, f"posts/{recent.pk}/react/", {"type":"love"})
    recent_row = get("accounts/profile/forest/posts/")["results"][0]
    assert recent_row["is_saved"] and recent_row["reactions"]["mine"] == ["love"]
    latest = get("posts/?tab=latest&page=1")["results"]
    assert all(row["id"] != str(old.pk) for row in latest)
    initial = client.get("/api/posts/?tab=for_you")
    seed = initial["X-Feed-Seed"]
    first = initial.data
    assert first["next"] and all(row["id"] != str(old.pk) for row in first["results"])
    rows = first["results"] + get(f"posts/?tab=for_you&page=2&seed={seed}")["results"]
    matches = [row for row in rows if row["author_info"]["username"] == "forest"]
    print("Named feed rows", [row["content"] for row in matches])
    assert [row["content"] for row in matches] == ["Recent public"]
    assert len(set(row["id"] for row in rows)) == len(rows)
    masked = next(row for row in rows if row["content"] == "Anonymous")
    assert masked["is_anonymous"] and masked["author_info"]["type"] == "anonymous"
    assert not masked["author_info"]["username"] and not masked["author_info"]["clickable"]
    assert not any(row["content"] in ("Pending", "Removed", "Flagged", "Soft deleted") for row in rows)
    detail = client.get(f"/api/posts/{recent.pk}/")
    print("Post detail", detail.status_code, detail.exc_info and str(detail.exc_info[1]))
    assert detail.status_code == 200 and detail.data["content"] == "Recent public"
    b.is_profile_private = True
    b.save()
    private = client.get("/api/accounts/profile/forest/")
    print("Private profile", private.status_code)
    assert private.status_code in (403,404) and not private.data.get("bio")
    assert get("accounts/profile/forest/posts/")["count"] == 0
    b.is_profile_private = False
    b.save()
    for blocker, blocked in [(a, b), (b, a)]:
        block = Block.objects.create(blocker=blocker, blocked=blocked)
        assert not any(row["author_info"]["username"] == "forest" for row in get("posts/")["results"])
        assert get("accounts/profile/forest/posts/")["count"] == 0
        header = get("accounts/profile/forest/")
        assert header["blocked_by_me"] or header["has_blocked_me"]
        block.delete()
    print("PASS history, saved and reaction state, anonymous masking, deletion, privacy and blocking")
