from django.conf import settings
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

ACCESS_COOKIE_NAME = "access_token"
REFRESH_COOKIE_NAME = "refresh_token"


class CookieOrHeaderJWTAuthentication(JWTAuthentication):
    """
    Authenticate requests via standard Authorization: Bearer <token> header
    or fallback to HttpOnly 'access_token' cookie.
    """

    def authenticate(self, request: Request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            if raw_token is not None:
                validated_token = self.get_validated_token(raw_token)
                return self.get_user(validated_token), validated_token

        cookie_token = request.COOKIES.get(ACCESS_COOKIE_NAME)
        if not cookie_token:
            return None

        try:
            validated_token = self.get_validated_token(cookie_token)
            return self.get_user(validated_token), validated_token
        except (InvalidToken, TokenError):
            return None


class CookieJWTAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = "accounts.authentication.CookieOrHeaderJWTAuthentication"
    name = "BearerAuth"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
        }



def set_jwt_cookies(
    response: Response,
    access_token: str,
    refresh_token: str | None = None,
) -> Response:
    secure_cookie = not settings.DEBUG
    access_lifetime = int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds())
    refresh_lifetime = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())

    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=access_lifetime,
        httponly=True,
        secure=secure_cookie,
        samesite="Lax",
        path="/",
    )
    if refresh_token:
        response.set_cookie(
            key=REFRESH_COOKIE_NAME,
            value=refresh_token,
            max_age=refresh_lifetime,
            httponly=True,
            secure=secure_cookie,
            samesite="Lax",
            path="/",
        )
    return response


def clear_jwt_cookies(response: Response) -> Response:
    response.delete_cookie(key=ACCESS_COOKIE_NAME, path="/", samesite="Lax")
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/", samesite="Lax")
    return response
