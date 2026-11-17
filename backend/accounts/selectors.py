from accounts.models import StoreProfile


def resolve_store_profile(
    request, *, create_for_authenticated: bool = True
) -> StoreProfile | None:
    """Resolve the StoreProfile strictly for the authenticated user."""
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return None
    if create_for_authenticated:
        profile, _ = StoreProfile.objects.get_or_create(
            user=user,
            defaults={"store_name": f"{user.username} Store"},
        )
        return profile
    return StoreProfile.objects.filter(user=user).first()
