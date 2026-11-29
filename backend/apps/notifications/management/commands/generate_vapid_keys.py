from django.core.management.base import BaseCommand

from apps.notifications import webpush


class Command(BaseCommand):
    help = (
        "Make the key pair browser push needs. Run it once, put the two values in the host's "
        "settings (VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, plus VAPID_SUBJECT), and keep the "
        "private one secret. Changing them later switches every browser's alerts off."
    )

    def handle(self, *args, **options):
        public, private = webpush.generate_keys()
        self.stdout.write(f"VAPID_PUBLIC_KEY={public}")
        self.stdout.write(f"VAPID_PRIVATE_KEY={private}")
        self.stdout.write(
            "VAPID_SUBJECT=mailto:you@example.com"
            "   (a real contact address, or the website's https address)"
        )
