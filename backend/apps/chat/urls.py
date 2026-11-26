from django.urls import path

from . import views

urlpatterns = [
    path("chats/", views.ConversationsView.as_view(), name="chats"),
    path("chats/open/", views.OpenConversationView.as_view(), name="chat-open"),
    path("chats/unread/", views.UnreadView.as_view(), name="chat-unread"),
    path("chats/<uuid:pk>/messages/", views.MessagesView.as_view(), name="chat-messages"),
    path("chats/<uuid:pk>/read/", views.MarkConversationReadView.as_view(), name="chat-read"),
]
