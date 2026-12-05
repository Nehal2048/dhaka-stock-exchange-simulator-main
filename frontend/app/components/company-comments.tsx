// Feature 20: Company-Wise Discussion and Comments · Owner: Tahmid · Sprint 3
// API calls: lib/comments-api.ts · UML User -- Comment --> Company.
// This company's discussion, shown on its page (already placed in company-details.tsx).
// Build the feature inside this component so the company page file doesn't need editing.
"use client";

import { useEffect, useState } from "react";
import { commentsApi, Comment } from "../../lib/comments-api";
import { api } from "../../lib/api"; // Added to fetch the user's role

export function CompanyComments({ symbol }: { symbol: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false); // New state to track admin status

  // Check if the current user is an admin on component mount
  useEffect(() => {
    api.me()
      .then((user) => setIsAdmin(user.role === "admin"))
      .catch(() => setIsAdmin(false)); // Fails silently if the user is not logged in
  }, []);

  // Load existing comments
  useEffect(() => {
    async function fetchComments() {
      try {
        const data = await commentsApi.getBySymbol(symbol);
        setComments(data);
      } catch (err: any) {
        setError("Failed to load comments.");
      } finally {
        setLoading(false);
      }
    }
    fetchComments();
  }, [symbol]);

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    setSubmitting(true);
    setError("");
    try {
      const postedComment = await commentsApi.create(symbol, newComment);
      setComments([postedComment, ...comments]);
      setNewComment(""); 
    } catch (err: any) {
      setError(err.message || "You must be logged in to post a comment.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle deleting a comment
  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this comment?")) return;
    try {
      await commentsApi.delete(id);
      setComments(comments.filter(c => c.id !== id));
    } catch (err: any) {
      alert(err.message || "Failed to delete comment");
    }
  };

  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold text-foreground">Discussion Board</h2>
      
      {error && <div className="mb-4 p-3 bg-danger-bg text-danger text-sm rounded border border-danger-border">{error}</div>}

      <form onSubmit={handleSubmit} className="mb-6">
        <textarea
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          placeholder={`Share your thoughts on ${symbol}...`}
          className="w-full bg-background border border-border rounded p-3 text-sm text-foreground focus:outline-none focus:border-primary resize-none h-24"
          disabled={submitting}
        />
        <div className="flex justify-end mt-2">
          <button 
            type="submit" 
            disabled={submitting || !newComment.trim()}
            className="bg-primary text-primary-foreground px-4 py-2 rounded text-sm font-medium hover:bg-primary-hover disabled:opacity-50 transition-colors"
          >
            {submitting ? "Posting..." : "Post Comment"}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-muted text-sm text-center py-4">Loading discussion...</p>
      ) : comments.length > 0 ? (
        <ul className="space-y-4">
          {comments.map((comment) => (
            <li key={comment.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="font-medium text-foreground text-sm">{comment.authorName}</span>
                  <span className="text-muted text-xs ml-2">
                    {new Date(comment.createdAt).toLocaleDateString()} at {new Date(comment.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                  </span>
                  {comment.updatedAt && (
                    <span className="text-muted text-xs italic ml-2">(edited)</span>
                  )}
                </div>
                
                {/* The crucial fix: Admins now see this button for EVERY comment */}
                {(comment.mine || isAdmin) && (
                  <button 
                    onClick={() => handleDelete(comment.id)}
                    className="text-danger hover:underline text-xs"
                  >
                    Delete
                  </button>
                )}
              </div>
              <p className="text-sm text-muted whitespace-pre-wrap">{comment.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-center py-8 bg-background rounded border border-border">
          <p className="text-muted text-sm">No comments yet. Be the first to start the discussion!</p>
        </div>
      )}
    </section>
  );
}