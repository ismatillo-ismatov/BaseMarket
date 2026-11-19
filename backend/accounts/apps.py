from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "accounts"
    verbose_name = "Seller Accounts & Store Profiles"

    def ready(self):
        import accounts.authentication  # noqa: F401

