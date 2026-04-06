"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useConversations } from "@/hooks/useConversations";
import { ChatSidebar } from "@/components/chat/ChatSidebar";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const {
    conversations,
    createConversation,
    deleteConversation,
    renameConversation,
    refresh,
  } = useConversations();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [user, loading, router]);

  // Refresh sidebar when navigating
  useEffect(() => {
    refresh();
  }, [pathname, refresh]);

  if (loading || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  const activeId = pathname.startsWith("/chat/")
    ? pathname.split("/chat/")[1]
    : undefined;

  async function handleNewChat() {
    const lastModel =
      typeof window !== "undefined"
        ? localStorage.getItem("cya_last_model") || "gemini-2.5-flash"
        : "gemini-2.5-flash";
    const conv = await createConversation(lastModel);
    router.push(`/chat/${conv.id}`);
    setSidebarOpen(false);
  }

  async function handleDelete(id: string) {
    await deleteConversation(id);
    if (activeId === id) {
      router.push("/chat");
    }
  }

  return (
    <div className="flex h-screen bg-bg">
      {/* Desktop sidebar */}
      <div className="hidden w-64 flex-shrink-0 border-r border-border md:block">
        <ChatSidebar
          conversations={conversations}
          activeId={activeId}
          onNewChat={handleNewChat}
          onDelete={handleDelete}
          onRename={renameConversation}
        />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full w-72">
            <ChatSidebar
              conversations={conversations}
              activeId={activeId}
              onNewChat={handleNewChat}
              onDelete={handleDelete}
              onRename={renameConversation}
              onClose={() => setSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-muted hover:bg-card-bg hover:text-white md:hidden"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-sm font-semibold text-white">ChooseYourAgent</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted">{user.name}</span>
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="rounded-lg px-3 py-1.5 text-xs text-muted transition-colors hover:bg-card-bg hover:text-white"
            >
              Logout
            </button>
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}
