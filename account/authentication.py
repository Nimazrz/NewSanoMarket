from rest_framework.authentication import SessionAuthentication


class CsrfExemptSessionAuthentication(SessionAuthentication):
    """Session auth without blocking API calls from the JS storefront when CSRF token is omitted."""

    def enforce_csrf(self, request):
        return
