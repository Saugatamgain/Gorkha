import React, { useState } from "react";
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { MessageSquare, Send } from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { SupportTicket, TicketMessage, UserAccount } from "../types";
import { formatTimestamp } from "../utils/currency";

interface SupportViewProps {
  userAccount: UserAccount | null;
  tickets: SupportTicket[];
  onTicketNotice: (msg: string) => void;
  onRequireAuth: () => void;
}

export const SupportView: React.FC<SupportViewProps> = ({
  userAccount,
  tickets,
  onTicketNotice,
  onRequireAuth,
}) => {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<SupportTicket["category"]>("Order Issue");
  const [priority, setPriority] = useState<SupportTicket["priority"]>("Medium");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const activeTicket =
    tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null;

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAccount) {
      onRequireAuth();
      return;
    }
    if (subject.trim().length < 3 || message.trim().length < 3) return;
    setSubmitting(true);
    const ticketRef = doc(collection(db, "support_tickets"));
    const firstMsg: TicketMessage = {
      sender: "user",
      text: message.trim().slice(0, 1000),
      timestamp: new Date().toISOString(),
    };
    try {
      await setDoc(ticketRef, {
        userId: userAccount.uid,
        userEmail: userAccount.email,
        subject: subject.trim().slice(0, 160),
        category,
        priority,
        status: "Open",
        messages: [firstMsg],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubject("");
      setMessage("");
      setSelectedTicketId(ticketRef.id);
      onTicketNotice("Support ticket submitted. Our team will respond shortly.");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `support_tickets/${ticketRef.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAccount || !activeTicket || !replyText.trim()) return;
    if (activeTicket.messages.length >= 50) return;

    const nextMessages: TicketMessage[] = [
      ...activeTicket.messages,
      {
        sender: "user",
        text: replyText.trim().slice(0, 1000),
        timestamp: new Date().toISOString(),
      },
    ];

    try {
      await updateDoc(doc(db, "support_tickets", activeTicket.id), {
        messages: nextMessages,
        status: "Open",
        updatedAt: serverTimestamp(),
      });
      setReplyText("");
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `support_tickets/${activeTicket.id}`
      );
    }
  };

  if (!userAccount) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
        <h3 className="text-base font-semibold">Sign in to Open a Support Ticket</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Submit order inquiries, payment verifications, or complaints and chat
          with support directly.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          Login / Register
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Open New Support Ticket
        </h3>
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Subject
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Order #12ab refill or eSewa credit"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as SupportTicket["category"])
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              >
                <option value="Order Issue">Order Issue</option>
                <option value="Payment">Payment</option>
                <option value="API">API</option>
                <option value="Complaint">Complaint</option>
                <option value="General">General</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as SupportTicket["priority"])
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Message
            </label>
            <textarea
              rows={4}
              required
              minLength={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your order ID, payment reference, or complaint..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {submitting ? "Submitting..." : "Submit Ticket"}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Your Support Threads ({tickets.length})
          </h3>
        </div>

        {tickets.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No support tickets yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto">
              {tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelectedTicketId(ticket.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    activeTicket?.id === ticket.id
                      ? "bg-indigo-50/70 dark:bg-indigo-950/30"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {ticket.subject}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {ticket.category} · {ticket.status} · {formatTimestamp(ticket.createdAt)}
                  </div>
                </button>
              ))}
            </div>

            <div className="md:col-span-7 flex flex-col h-[440px]">
              {activeTicket && (
                <>
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {activeTicket.subject}
                    </div>
                    <div className="text-xs text-slate-500">
                      {activeTicket.category} · Priority: {activeTicket.priority} · Status:{" "}
                      {activeTicket.status}
                    </div>
                  </div>
                  <div className="flex-1 p-4 space-y-3 overflow-y-auto">
                    {activeTicket.messages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-lg text-sm max-w-[85%] ${
                          m.sender === "admin"
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 mr-auto"
                            : "bg-indigo-600 text-white ml-auto"
                        }`}
                      >
                        <div className="text-[11px] opacity-75 mb-1">
                          {m.sender === "admin" ? "Support Admin" : "You"}
                        </div>
                        <div className="whitespace-pre-wrap">{m.text}</div>
                      </div>
                    ))}
                  </div>
                  {activeTicket.status !== "Closed" ? (
                    <form
                      onSubmit={handleSendReply}
                      className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a reply..."
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Send
                      </button>
                    </form>
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-500 border-t border-slate-200 dark:border-slate-800">
                      <MessageSquare className="w-3.5 h-3.5 inline mr-1" />
                      This ticket is closed.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
