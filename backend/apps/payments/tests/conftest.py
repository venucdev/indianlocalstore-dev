import itertools
import json

import pytest
import responses

from .fakes import API, HOOK_SECRET, KEY_SECRET


@pytest.fixture
def rzp(settings):
    """Razorpay switched on, and its API replaced by a recording fake."""
    settings.RAZORPAY_KEY_ID = "rzp_test_abc"
    settings.RAZORPAY_KEY_SECRET = KEY_SECRET
    settings.RAZORPAY_WEBHOOK_SECRET = HOOK_SECRET
    ids = itertools.count(1)

    def make_order(request):
        return 200, {}, json.dumps({"id": f"order_T{next(ids)}"})

    # Refunds are not registered here: a test that expects one calls allow_refunds().
    with responses.RequestsMock(assert_all_requests_are_fired=False) as mock:
        mock.add_callback(responses.POST, f"{API}/orders", make_order, "application/json")
        yield mock
