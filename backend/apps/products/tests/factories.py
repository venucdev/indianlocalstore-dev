from decimal import Decimal

import factory

from apps.products.models import Category, Product, ProductVariant
from apps.shops.tests.factories import ShopFactory


class CategoryFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Category
        django_get_or_create = ("slug",)

    name = "Grocery"
    slug = "grocery"


class ProductFactory(factory.django.DjangoModelFactory):
    """A product with no variants yet; add them with VariantFactory."""

    class Meta:
        model = Product

    shop = factory.SubFactory(ShopFactory)
    category = factory.SubFactory(CategoryFactory)
    name = factory.Sequence(lambda n: f"Product {n}")
    slug = factory.Sequence(lambda n: f"product-{n}")


class VariantFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = ProductVariant

    product = factory.SubFactory(ProductFactory)
    name = "1 kg"
    price = Decimal("100.00")
    stock_quantity = 20
