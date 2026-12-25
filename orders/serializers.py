from rest_framework import serializers

from .models import Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    get_cost = serializers.IntegerField(read_only=True)

    class Meta:
        model = OrderItem
        fields = ["id", "order", "product", "price", "quantity", "get_cost"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    address = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id",
            "buyer",
            "address",
            "first_name",
            "last_name",
            "phone",
            "created",
            "updated",
            "status",
            "items",
            "total_price",
        ]

    def get_address(self, obj: Order):
        if not obj.address:
            return None
        return {
            "province": obj.address.province,
            "city": obj.address.city,
            "postal_code": obj.address.postal_code,
            "address": obj.address.address,
        }
