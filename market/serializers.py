from django.db.models import Avg
from rest_framework import serializers

from .models import Comment, Product, ProductImage, ProductInfo, ProductRating


class ProductInfoSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductInfo
        fields = ["title", "text"]


class ProductImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["product", "image_url", "title", "description"]

    def get_image_url(self, obj: ProductImage):
        if not obj.image_file:
            return None
        if obj.image_file.startswith("http://") or obj.image_file.startswith("https://"):
            return obj.image_file
        request = self.context.get("request")
        path = obj.image_file if obj.image_file.startswith("/") else f"/{obj.image_file}"
        return request.build_absolute_uri(path) if request else path


class CommentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Comment
        fields = ["id", "user", "product", "title", "text"]
        read_only_fields = ["id", "user"]


class ProductRatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductRating
        fields = ["product", "stars"]


class ProductSerializer(serializers.ModelSerializer):
    info = ProductInfoSerializer(many=True, read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    comments = CommentSerializer(many=True, read_only=True)
    average_rating = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "owner",
            "category",
            "price",
            "offer",
            "offer_price",
            "description",
            "inventory",
            "sold_count",
            "info",
            "images",
            "average_rating",
            "comments",
        ]
        read_only_fields = ["id", "owner", "offer_price", "sold_count"]

    def get_average_rating(self, obj: Product):
        annotated = getattr(obj, "average_rating", None)
        if annotated is not None:
            return round(float(annotated), 2)
        agg = obj.ratings.aggregate(avg=Avg("stars"))["avg"]
        return round(float(agg), 2) if agg is not None else None


class RelatedProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = ["id", "name", "category", "price", "offer", "offer_price", "images"]
