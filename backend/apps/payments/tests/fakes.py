"""A pretend Razorpay for tests: switched on by the `rzp` fixture in conftest.py."""

import itertools
import json
import re

import responses

from apps.payments import razorpay

API = razorpay.API
KEY_SECRET = "key-secret"
HOOK_SECRET = "hook-secret"


def allow_refunds(mock, status="pending"):
    """Let Razorpay accept refunds, answering with the given refund status."""
    counter = itertools.count(1)

    def make_refund(request):
        return 200, {}, json.dumps({"id": f"rfnd_T{next(counter)}", "status": status})

    mock.add_callback(
        responses.POST, re.compile(rf"{API}/payments/.+/refund"), make_refund, "application/json"
    )


def calls_to(mock, path_end):
    return [call for call in mock.calls if call.request.url.endswith(path_end)]
