from django.contrib import admin
from .models import Comment, Product, ProductImage, ProductInfo, ProductRating

admin.site.register(Product)
admin.site.register(ProductInfo)
admin.site.register(ProductImage)
admin.site.register(ProductRating)
admin.site.register(Comment)
