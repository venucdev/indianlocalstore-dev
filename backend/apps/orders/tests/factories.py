from decimal import Decimal

from apps.orders import services
from apps.orders.models import Cart, CartItem, Order
from apps.products.tests.factories import ProductFactory, VariantFactory
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import AddressFactory, UserFactory

# About half a kilometre from the default ShopFactory location, so it is inside any delivery radius.
NEAR_SHOP = {"latitude": Decimal("12.935200"), "longitude": Decimal("77.624500")}
FAR_FROM_SHOP = {"latitude": Decimal("13.100000"), "longitude": Decimal("77.700000")}


def stocked_variant(
    shop=None, *, price="100.00", sale_price=None, stock=20, name="Toor Dal", **product
):
    """One buyable size at a shop, with its product."""
    shop = shop or ShopFactory()
    item = ProductFactory(shop=shop, name=name, **product)
    return VariantFactory(
        product=item,
        price=Decimal(price),
        sale_price=Decimal(sale_price) if sale_price else None,
        stock_quantity=stock,
    )


def put_in_cart(user, variant, quantity=1) -> CartItem:
    cart, _ = Cart.objects.get_or_create(user=user)
    return CartItem.objects.create(cart=cart, variant=variant, quantity=quantity)


def home_address(user, **extra):
    return AddressFactory(user=user, **{**NEAR_SHOP, **extra})


def place(
    user=None, variant=None, *, quantity=1, fulfillment="pickup", payment="cod", **options
) -> Order:
    """A placed order, built through the real checkout. Pickup unless an address is wanted."""
    user = user or UserFactory()
    variant = variant or stocked_variant()
    put_in_cart(user, variant, quantity)
    if fulfillment == "delivery" and "address_id" not in options:
        options["address_id"] = home_address(user).pk
    return services.place_order(
        customer=user,
        shop_id=variant.product.shop_id,
        fulfillment_type=fulfillment,
        payment_method=payment,
        **options,
    )
