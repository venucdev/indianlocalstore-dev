from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.locations.importer import parse_directory, read_csv
from apps.locations.models import Pincode

BATCH_SIZE = 5000


class Command(BaseCommand):
    help = (
        "Load the India Post pincode directory (CSV from data.gov.in) into the database. "
        "Replaces any existing directory, so it is safe to run again."
    )

    def add_arguments(self, parser):
        parser.add_argument("csv_path", type=Path, help="Path to the downloaded CSV file.")

    def handle(self, *args, csv_path: Path, **options):
        if not csv_path.is_file():
            raise CommandError(f"{csv_path} is not a file.")

        offices, notes = parse_directory(read_csv(csv_path))
        if not offices:
            raise CommandError("No usable rows found. Is this the pincode directory CSV?")

        # Swap the whole directory in one transaction so lookups never see a half-loaded table.
        with transaction.atomic():
            Pincode.objects.all().delete()
            Pincode.objects.bulk_create(offices, batch_size=BATCH_SIZE)

        self.stdout.write(self.style.SUCCESS(f"Loaded {len(offices)} post offices."))
        for reason, count in notes.most_common():
            self.stdout.write(f"  {reason}: {count}")
