import django_filters

from .models import Product


class ProductFilter(django_filters.FilterSet):
    price__range = django_filters.CharFilter(method="filter_price_range")

    class Meta:
        model = Product
        fields = {
            "category": ["exact"],
            "name": ["iexact", "icontains"],
            "description": ["iexact", "icontains"],
            "price": ["exact", "lt", "gt"],
        }

    def filter_price_range(self, queryset, name, value):
        try:
            parts = str(value).split(",")
            if len(parts) == 2:
                return queryset.filter(price__gte=int(parts[0]), price__lte=int(parts[1]))
        except ValueError:
            pass
        return queryset
