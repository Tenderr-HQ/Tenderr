"""Run via current-contract.py --feed with staging apps on PYTHONPATH."""
from datetime import timedelta
from uuid import UUID
from django.utils.timezone import now
from apps.accounts.models import User, Block
from apps.posts.constants import POST_CATEGORIES
from apps.posts.models import Post, Comment


def verify(a, b, post, client):
    c = User.objects.create(username="third",email="third@example.invalid",email_verified_at=now())
    def create(author=c, hours=0, status="approved", removed=False):
        row = Post.objects.create(author=author, content="Fixture", category=POST_CATEGORIES[0][0],
                                  intent="advice", status=status, is_removed=removed)
        Post.objects.filter(pk=row.pk).update(created_at=now()-timedelta(hours=hours))
        return str(row.pk)

    def page(tab="for_you", n=1, seed=None):
        params = dict(tab=tab, page=n)
        if seed:
            params["seed"] = seed
        r = client.get("/api/posts/", params)
        assert r.status_code == 200, r.status_code
        return [str(p["id"]) for p in r.data["results"]], r.get("X-Feed-Seed")

    Post.objects.filter(pk=post.pk).update(author=c)
    expected = {str(post.pk)} | {create(hours=i) for i in range(44)}
    older, ancient = create(hours=49), create(hours=169)
    create(removed=True)
    create(status="pending")
    create(b)
    Block.objects.create(blocker=a, blocked=b)
    Comment.objects.create(post=post, author=a, content="Hello", status="approved")
    first, seed = page()
    assert UUID(seed).version == 4 and page(seed=seed) == (first, None)
    own = create(a)
    if not Post.objects.public().visible_to(a).filter(pk=own).exists():
        print("VISIBILITY viewer excluded by block")
    Post.objects.filter(pk=own).delete()
    second = page(n=2, seed=seed)[0]
    all_ids = first + second + page(n=3, seed=seed)[0]
    assert len(all_ids) == len(expected) and set(all_ids) == expected
    assert page()[0] != first
    latest = sum((page("latest", i)[0] for i in range(1,4)), [])
    assert latest == list(map(str, Post.objects.filter(pk__in=expected | {older}).order_by("-created_at").values_list("id",flat=True)))
    for tab in ("most_discussed", "recommended"):
        ids = sum((page(tab, i)[0] for i in range(1,4)), [])
        assert ids[0] == str(post.pk) and (ancient in ids) == (tab == "most_discussed")
    print("PASS stable 45 posts, visibility, windows, discussion and recommendation")
    for _ in range(100):
        added = create()
        if added in page(seed=seed)[0]:
            break
        Post.objects.filter(pk=added).delete()
    assert first[-1] in page(n=2,seed=seed)[0]
    print("CONTRACT VIOLATION insertion repeated the last page-one ID")
    Post.objects.filter(pk=added).delete()
    for change in ("delete", "expire"):
        rows = Post.objects.filter(pk=first[0])
        if change == "delete":
            rows.update(is_removed=True)
        else:
            rows.update(is_removed=False,created_at=now()-timedelta(hours=49))
        assert second[0] not in page(n=2,seed=seed)[0]
        print("CONTRACT VIOLATION", change, "skipped the first page-two ID")
