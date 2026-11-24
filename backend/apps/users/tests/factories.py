import factory

from apps.users.models import Address, User

DEFAULT_PASSWORD = "Sturdy-pass-2026"

# Tests pin the OTP generator to this code (see conftest.py), so a wrong code is always wrong.
KNOWN_CODE = "482910"
WRONG_CODE = "000000"


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    email = factory.Sequence(lambda n: f"person{n}@example.com")
    full_name = "Lakshmi K"
    is_verified = True

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        password = kwargs.pop("password", DEFAULT_PASSWORD)
        return model_class.objects.create_user(password=password, **kwargs)


class SellerFactory(UserFactory):
    role = User.Role.SELLER


class AddressFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Address

    user = factory.SubFactory(UserFactory)
    label = Address.Label.HOME
    recipient_name = "Lakshmi K"
    phone = "+919876543210"
    line1 = "Flat 302, Sunrise Apartments"
    locality = "Koramangala"
    city = "Bengaluru"
    state = "Karnataka"
    pincode = "560095"
