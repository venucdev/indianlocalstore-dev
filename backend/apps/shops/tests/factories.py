from decimal import Decimal

import factory

from apps.shops.models import KycDocument, Shop
from apps.users.tests.factories import SellerFactory

# A point in Koramangala, Bengaluru, used as "where the shopper stands" in many tests.
KORAMANGALA = (12.9352, 77.6245)


class ShopFactory(factory.django.DjangoModelFactory):
    """An approved, open shop about half a kilometre from KORAMANGALA."""

    class Meta:
        model = Shop

    owner = factory.SubFactory(SellerFactory)
    name = factory.Sequence(lambda n: f"Shop {n}")
    slug = factory.Sequence(lambda n: f"shop-{n}")
    phone = "+919845012345"
    line1 = "42, 5th Block"
    locality = "Koramangala"
    city = "Bengaluru"
    state = "Karnataka"
    pincode = "560095"
    latitude = Decimal("12.933500")
    longitude = Decimal("77.620500")
    status = Shop.Status.ACTIVE
    is_open = True


def send_kyc_papers(shop: Shop) -> Shop:
    """Give a shop both required documents, as an owner would before asking for approval."""
    for kind in KycDocument.REQUIRED:
        KycDocument.objects.create(
            shop=shop, kind=kind, public_id=f"ils/shops/{shop.id}/kyc/{kind}-photo"
        )
    return shop
