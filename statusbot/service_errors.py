"""Structured errors from the main service, without parsing translated messages."""

class MainServiceError(RuntimeError):
    def __init__(self, status: int, message: str, *, code: str = "", invite_url: str = ""):
        super().__init__(message)
        self.status = status
        self.code = code
        self.invite_url = invite_url
