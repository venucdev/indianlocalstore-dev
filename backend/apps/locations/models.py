from django.db import models


class Pincode(models.Model):
    """One post office from the India Post pincode directory (loaded by a command)."""

    pincode = models.CharField(max_length=6, db_index=True)
    office_name = models.CharField(max_length=100)
    district = models.CharField(max_length=80)
    state = models.CharField(max_length=60)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    class Meta:
        ordering = ["state", "district", "office_name"]
        indexes = [
            models.Index(fields=["state", "district"]),
            models.Index(fields=["latitude", "longitude"]),
        ]

    def __str__(self) -> str:
        return f"{self.office_name}, {self.district} {self.pincode}"
