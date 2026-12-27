"""Isolated checks invoked through current-contract.py --settings."""
def verify(a, b, post, client, request):
    from apps.accounts.models import User
    client.raise_request_exception = False
    issues = []

    def probe(user, method, route, data=None, expected=(200, 201, 204)):
        client.force_authenticate(user=user)
        result = getattr(client, method)("/api/" + route, data, format="json")
        if result.status_code not in expected:
            issues.append((method, route, result.status_code, result.exc_info[0].__name__ if result.exc_info else ""))
        return getattr(result, "data", None)

    for name, patch in {
        "privacy":{"is_profile_private":True},
        "security":{"login_alerts":True},
        "appearance":{"theme":"light","reduce_motion":True},
        "language":{"language":"fr"},
        "data-storage":{"auto_save_drafts":True,"keep_anonymous_history":False},
    }.items():
        route = "settings/" + name + "/"
        probe(a,"patch",route,patch)
        saved = probe(a,"get",route)
        if saved and all(saved.get(key)==value for key,value in patch.items()):
            print("PASS PATCH and GET",name)
        else:
            issues.append(("persistence",name))
    for route in ["settings/account/", "settings/help/", "accounts/me/"]:
        probe(a,"get",route)
    probe(a,"get","accounts/me/sessions/")
    assert probe(a,"post","accounts/forest/block/")["blocked"]
    assert probe(a,"get","accounts/blocks/")["count"]==1
    assert not probe(a,"post","accounts/forest/block/")["blocked"]
    print("PASS block, list and unblock")
    probe(a,"post","settings/data-storage/export/")
    probe(a,"post","settings/data-storage/delete/")
    probe(a,"delete","settings/data-storage/delete/")
    assert probe(a,"get","settings/data-storage/")["delete_scheduled_at"] is None
    staff = User.objects.create(username="staff_fixture",is_staff=True,email="staff@example.invalid",email_verified_at=a.email_verified_at)
    admin = User.objects.create(username="admin_fixture",is_staff=True,is_superuser=True,email="admin@example.invalid",email_verified_at=a.email_verified_at)
    pending = User.objects.create(username="pending_fixture",email="pending@example.invalid")
    for queue in ["flags","reports"]:
        for viewer in [a,pending,staff,admin]:
            probe(viewer,"get","moderation/queue/"+queue+"/",expected=(200,) if viewer.is_staff else (403,))
    payload={"content_type":"post","object_id":str(post.pk),"reason":"spam","details":"Fixture"}
    probe(pending,"post","moderation/reports/",payload,(403,))
    probe(b,"post","moderation/reports/",payload)
    route="moderation/content/post/"+str(post.pk)+"/status/"
    probe(b,"post",route,{"status":"removed"},(403,))
    for viewer,status in [(staff,"flagged"),(admin,"approved"),(staff,"removed")]:
        probe(viewer,"post",route,{"status":status,"note":"Fixture","auto_resolve":True})
        post.refresh_from_db()
        if post.status != status:
            issues.append(("status",status))
    print("Unexpected results",issues)
    assert not issues
