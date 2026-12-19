// Feature 20: Company-Wise Discussion and Comments · Owner: Tahmid · Sprint 3
// UML: Comment (User "1" -- "0..*" Comment : writes, Comment --> Company : about) · Table: comments
// PLACEHOLDER: replace each "not implemented" body.
import { ForbiddenException, Injectable, NotFoundException, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { supabase } from '../config';

export interface Comment {
  id: number;
  symbol: string;
  body: string;
  authorName: string; 
  mine: boolean; 
  createdAt: string; 
  updatedAt: string | null;
}

@Injectable()
export class CommentModel {
  
  async findBySymbol(symbol: string, viewerId: string): Promise<Comment[]> {
    const { data, error } = await supabase()
      .from('comments')
      .select('*, profiles(name)')
      .eq('symbol', symbol)
      .order('created_at', { ascending: false });

    if (error) throw new InternalServerErrorException('Failed to load comments');

    return data.map((item: any) => ({
      id: item.id,
      symbol: item.symbol,
      body: item.body,
      authorName: item.profiles?.name || 'Unknown User',
      mine: item.user_id === viewerId, // Checks if the logged-in user wrote it
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    }));
  }

  async create(userId: string, symbol: string, body: string): Promise<Comment> {
    const { data, error } = await supabase()
      .from('comments')
      .insert([{ user_id: userId, symbol, body }])
      .select('*, profiles(name)')
      .single();

    if (error) {
      if (error.code === '42501') throw new ForbiddenException('Comment posting is restricted');
      if (error.code === '23503') throw new NotFoundException(`Company ${symbol} not found`);
      throw new InternalServerErrorException('Failed to post comment');
    }

    return {
      id: data.id,
      symbol: data.symbol,
      body: data.body,
      authorName: data.profiles?.name || 'Unknown User',
      mine: true,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async edit(userId: string, id: number, body: string): Promise<Comment> {
    // Ensure the user owns the comment before updating
    const { data: existing } = await supabase().from('comments').select('user_id').eq('id', id).single();
    if (!existing || existing.user_id !== userId) throw new UnauthorizedException('You can only edit your own comments');

    const { data, error } = await supabase()
      .from('comments')
      .update({ body, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*, profiles(name)')
      .single();

    if (error?.code === '42501') throw new ForbiddenException('Comment editing is restricted');
    if (error) throw new InternalServerErrorException('Failed to edit comment');

    return {
      id: data.id,
      symbol: data.symbol,
      body: data.body,
      authorName: data.profiles?.name || 'Unknown User',
      mine: true,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async delete(user: { id: string; role: string }, id: number): Promise<void> {
    const { data: existing } = await supabase().from('comments').select('user_id').eq('id', id).single();
    if (!existing) throw new NotFoundException('Comment not found');
    
    // Admins can delete anything; regular users can only delete their own
    if (existing.user_id !== user.id && user.role !== 'admin') {
      throw new UnauthorizedException('You do not have permission to delete this comment');
    }

    const { error } = await supabase().from('comments').delete().eq('id', id);
    if (error) throw new InternalServerErrorException('Failed to delete comment');
  }
}

