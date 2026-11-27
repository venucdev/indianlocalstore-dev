from datetime import datetime
from decimal import Decimal

from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models

from apps.core.models import BaseModel
from apps.users.models import User, phone_validator

from .hours import is_within_hours, validate_opening_hours

pincode_validator = RegexValidator(r"^[1-9]\d{5}$", "Enter a 6-digit PIN code.")


class Shop(BaseModel):
    class Status(models.TextChoices):
        PENDING_KYC = "pending_kyc", "Waiting for approval"
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        REJECTED = "rejected", "Rejected"

    owner = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="shop",
        limit_choices_to={"role": User.Role.SELLER},
    )
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=80, unique=True)
    description = models.TextField(blank=True)
    primary_category = models.ForeignKey(
        "products.Category",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="shops",
        limit_choices_to={"parent__isnull": True},
    )
    phone = models.CharField(max_length=16, validators=[phone_validator])

    line1 = models.CharField(max_length=200)
    locality = models.CharField(max_length=100)
    city = models.CharField(max_length=80)
    district = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=60)
    pincode = models.CharField(max_length=6, validators=[pincode_validator])
    latitude = models.DecimalField(max_digits=9, decimal_places=6, db_index=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, db_index=True)

    delivery_radius_km = models.DecimalField(
        max_digits=4,
        decimal_places=1,
        default=Decimal("3.0"),
        validators=[MinValueValidator(Decimal("0.5")), MaxValueValidator(Decimal("15"))],
    )
    offers_delivery = models.BooleanField(default=True)
    offers_pickup = models.BooleanField(default=True)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0"))
    free_delivery_above = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    min_order_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0"))
    avg_prep_minutes = models.PositiveSmallIntegerField(
        default=20, validators=[MinValueValidator(5), MaxValueValidator(180)]
    )

    is_open = models.BooleanField(default=False)
    opening_hours = models.JSONField(default=dict, blank=True, validators=[validate_opening_hours])
    auto_accept_orders = models.BooleanField(default=False)

    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING_KYC)
    # Why the platform rejected or suspended the shop; shown to the owner.
    status_note = models.CharField(max_length=300, blank=True)
    commission_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    logo_public_id = models.CharField(max_length=200, blank=True)
    banner_public_id = models.CharField(max_length=200, blank=True)

    # Kept on the shop so listings don't average reviews on every request (reviews come in Phase 2).
    rating_avg = models.DecimalField(max_digits=2, decimal_places=1, default=Decimal("0"))
    rating_count = models.PositiveIntegerField(default=0)

    class Meta(BaseModel.Meta):
        constraints = [
            models.CheckConstraint(
                condition=models.Q(offers_delivery=True) | models.Q(offers_pickup=True),
                name="shop_offers_delivery_or_pickup",
            ),
        ]

    def __str__(self) -> str:
        return self.name

    @property
    def is_approved(self) -> bool:
        return self.status == self.Status.ACTIVE

    def accepts_orders(self, now: datetime | None = None) -> bool:
        """Approved, switched on by the owner, and inside today's opening hours."""
        return self.is_approved and self.is_open and is_within_hours(self.opening_hours, now)


class KycQueueItem(Shop):
    """Shops waiting for approval, as their own list in the admin. Same table as Shop."""

    class Meta:
        proxy = True
        verbose_name = "shop waiting for approval"
        verbose_name_plural = "KYC queue"


class KycDocument(BaseModel):
    """A photo of a document the owner uploaded so we can check the shop is real.

    The image itself lives in Cloudinary as a private ("authenticated") file; only its id is kept
    here, and an admin opens it through a link that expires after a few minutes.
    """

    class Kind(models.TextChoices):
        ID_PROOF = "id_proof", "ID proof (Aadhaar, PAN, voter ID)"
        SHOP_PROOF = "shop_proof", "Shop proof (trade licence, GST, FSSAI, rent agreement)"
        OTHER = "other", "Anything else that helps"

    # What the owner must send before the shop can be approved.
    REQUIRED = (Kind.ID_PROOF, Kind.SHOP_PROOF)

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="kyc_documents")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    public_id = models.CharField(max_length=200)

    class Meta(BaseModel.Meta):
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"{self.get_kind_display()} for {self.shop}"
