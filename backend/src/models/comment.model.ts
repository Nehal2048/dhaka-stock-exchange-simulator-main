// Feature 20: Company-Wise Discussion and Comments · Owner: Tahmid · Sprint 3
// UML: Comment (User "1" -- "0..*" Comment : writes, Comment --> Company : about) · Table: comments
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One comment on a company's discussion section.
export interface Comment {
  id: number;
  symbol: string;
  body: string; // UML body
  authorName: string; // profiles.name (comments.user_id references profiles.id)
  mine: boolean; // true when the logged-in user wrote it (shows Edit / Delete)
  createdAt: string; // UML createdAt
  updatedAt: string | null; // set when the comment was edited
}

@Injectable()
export class CommentModel {
  // TODO: one company's comments, newest first, with the author's name
  // (.select('*, profiles(name)')). Set `mine` for the viewer's own comments.
  async findBySymbol(symbol: string, viewerId: string): Promise<Comment[]> {
    throw new NotImplementedException(
      'Comments are not built yet (Feature 20)',
    );
  }

  // TODO: insert (user_id, symbol, body). An unknown symbol fails the foreign key: answer 404.
  async create(userId: string, symbol: string, body: string): Promise<Comment> {
    throw new NotImplementedException(
      'Comments are not built yet (Feature 20)',
    );
  }

  // UML edit(body): only the author can edit; also set updated_at.
  async edit(userId: string, id: number, body: string): Promise<Comment> {
    throw new NotImplementedException(
      'Comments are not built yet (Feature 20)',
    );
  }

  // UML delete(): the author can delete their own comment; an admin can delete any.
  async delete(user: { id: string; role: string }, id: number): Promise<void> {
    throw new NotImplementedException(
      'Comments are not built yet (Feature 20)',
    );
  }
}
