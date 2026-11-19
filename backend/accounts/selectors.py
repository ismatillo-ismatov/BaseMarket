from accounts.models import StoreProfile, User


def is_warehouse_user(user) -> bool:
    """Return True if the user is a Warehouse Manager, Staff, or Admin."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    role = str(getattr(user, "role", "") or "").upper()
    return bool(
        getattr(user, "is_staff", False)
        or getattr(user, "is_superuser", False)
        or role in (
            User.Role.WAREHOUSE_MANAGER,
            User.Role.ADMIN,
            "WAREHOUSE",
        )
        or user.has_perm("warehouse.change_stockininvoice")
    )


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

