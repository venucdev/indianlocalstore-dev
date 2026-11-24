import re
from pathlib import Path

import pytest
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.urls import reverse

from apps.products.icons import CATEGORY_ICONS
from apps.products.models import Category

pytestmark = pytest.mark.django_db

FIXTURE = Path(settings.BASE_DIR) / "fixtures" / "categories.json"
SHARED_ICONS = Path(settings.BASE_DIR).parent / "packages" / "shared" / "src" / "category-icons.ts"


def make(name, parent=None, **extra):
    slug = extra.pop("slug", name.lower().replace(" ", "-"))
    return Category.objects.create(name=name, slug=slug, parent=parent, **extra)


class TestModel:
    def test_a_sub_category_can_sit_under_a_top_level_one(self):
        grocery = make("Grocery")
        rice = Category(name="Rice", slug="rice", parent=grocery)

        rice.full_clean()  # no error

    def test_categories_stop_at_two_levels(self):
        grocery = make("Grocery")
        rice = make("Rice", parent=grocery)
        basmati = Category(name="Basmati", slug="basmati", parent=rice)

        with pytest.raises(ValidationError) as error:
            basmati.full_clean()

        assert "two levels" in str(error.value)

    def test_a_category_with_children_cannot_become_a_child(self):
        grocery = make("Grocery")
        make("Rice", parent=grocery)
        dairy = make("Dairy")

        grocery.parent = dairy
        with pytest.raises(ValidationError) as error:
            grocery.full_clean()

        assert "sub-categories" in str(error.value)

    def test_the_database_refuses_a_category_that_is_its_own_parent(self):
        grocery = make("Grocery")
        grocery.parent = grocery

        with pytest.raises(IntegrityError), transaction.atomic():
            grocery.save()

    def test_only_listed_icons_are_allowed(self):
        category = Category(name="Odd", slug="odd", icon="not_an_icon")

        with pytest.raises(ValidationError) as error:
            category.full_clean()

        assert "icon" in error.value.message_dict

    def test_slugs_are_unique(self):
        make("Grocery", slug="grocery")

        with pytest.raises(IntegrityError), transaction.atomic():
            make("Groceries", slug="grocery")

    def test_a_category_with_children_cannot_be_deleted_by_accident(self):
        from django.db.models import ProtectedError

        grocery = make("Grocery")
        make("Rice", parent=grocery)

        with pytest.raises(ProtectedError):
            grocery.delete()

    def test_the_name_shows_its_parent(self):
        grocery = make("Grocery")

        assert str(make("Rice", parent=grocery)) == "Grocery / Rice"


class TestTreeEndpoint:
    def test_returns_top_level_categories_with_their_children(self, api_client):
        grocery = make("Grocery", icon="local_grocery_store")
        make("Rice", parent=grocery)

        response = api_client.get(reverse("category-tree"))

        assert response.status_code == 200
        [top] = response.json()
        assert top["name"] == "Grocery"
        assert top["icon"] == "local_grocery_store"
        assert [child["name"] for child in top["children"]] == ["Rice"]
        assert set(top) == {"id", "name", "slug", "icon", "children"}
        assert set(top["children"][0]) == {"id", "name", "slug", "icon"}

    def test_needs_no_sign_in_and_may_be_cached(self, api_client):
        response = api_client.get(reverse("category-tree"))

        assert response.status_code == 200
        assert "public" in response["Cache-Control"]

    def test_follows_sort_order_then_name(self, api_client):
        make("Zebra", sort_order=1)
        make("Apple", sort_order=2)
        make("Mango", sort_order=2)

        names = [c["name"] for c in api_client.get(reverse("category-tree")).json()]

        assert names == ["Zebra", "Apple", "Mango"]

    def test_inactive_categories_are_hidden(self, api_client):
        grocery = make("Grocery")
        make("Rice", parent=grocery)
        make("Pulses", parent=grocery, is_active=False)
        make("Hidden", is_active=False)

        [top] = api_client.get(reverse("category-tree")).json()

        assert [c["name"] for c in top["children"]] == ["Rice"]

    def test_children_of_a_hidden_category_are_hidden_with_it(self, api_client):
        hidden = make("Hidden", is_active=False)
        make("Child", parent=hidden)

        assert api_client.get(reverse("category-tree")).json() == []

    def test_uses_two_queries_however_big_the_tree(self, api_client, django_assert_num_queries):
        for index in range(5):
            top = make(f"Top {index}")
            for child in range(4):
                make(f"Child {index}-{child}", parent=top)

        with django_assert_num_queries(2):
            api_client.get(reverse("category-tree"))


class TestSeedData:
    def load(self):
        call_command("loaddata", str(FIXTURE), verbosity=0)

    def test_the_seed_file_loads(self):
        self.load()

        assert Category.objects.filter(parent__isnull=True).count() == 10

    def test_loading_it_twice_changes_nothing(self):
        self.load()
        first = Category.objects.count()

        self.load()

        assert Category.objects.count() == first

    def test_every_top_level_category_has_three_to_six_children(self):
        self.load()

        for top in Category.objects.filter(parent__isnull=True):
            assert 3 <= top.children.count() <= 6, top.name

    def test_every_seeded_category_is_valid(self):
        self.load()

        for category in Category.objects.all():
            category.full_clean()  # catches bad icons, a third level, and so on

    def test_the_tree_endpoint_serves_the_seed_data(self, api_client):
        self.load()

        tree = api_client.get(reverse("category-tree")).json()

        assert len(tree) == 10
        assert tree[0]["name"] == "Grocery & Staples"
        assert sum(len(top["children"]) for top in tree) == 47


def test_the_icon_list_matches_the_one_the_apps_use():
    if not SHARED_ICONS.exists():
        pytest.skip("the shared package isn't next to the backend")

    source = SHARED_ICONS.read_text(encoding="utf-8")
    block = source[source.index("[") : source.index("] as const")]
    shared = re.findall(r'"([a-z_]+)"', block)

    assert tuple(shared) == CATEGORY_ICONS
