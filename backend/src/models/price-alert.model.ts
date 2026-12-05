// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
import { Injectable, InternalServerErrorException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { supabase } from '../config';
import { QuoteModel } from './quote.model';

export interface PriceAlert {
  id: number;
  symbol: string;
  name: string | null;
  targetPrice: number;
  direction: string;
  triggered: boolean;
  triggeredAt: string | null;
  read: boolean;
  createdAt: string;
  lastPrice: number | null;
}

@Injectable()
export class PriceAlertModel {
  // Inject the QuoteModel to fetch the latest prices
  constructor(private readonly quoteModel: QuoteModel) {}

  async findByUser(userId: string): Promise<PriceAlert[]> {
    // 1. Check for any newly triggered alerts first
    await this.checkAll(userId);

    // 2. Fetch the alerts with company names
    const { data, error } = await supabase()
      .from('price_alerts')
      .select('*, companies(name)')
      .eq('user_id', userId)
      .order('triggered_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) throw new InternalServerErrorException('Failed to fetch alerts');

    // 3. Attach the latest price for each alert
    return Promise.all(
      data.map(async (item: any) => {
        const latestPrice = await this.quoteModel.getLatestPrice(item.symbol);
        return {
          id: item.id,
          symbol: item.symbol,
          name: item.companies?.name || null,
          targetPrice: Number(item.target_price),
          direction: item.direction,
          triggered: item.triggered,
          triggeredAt: item.triggered_at,
          read: item.read,
          createdAt: item.created_at,
          lastPrice: latestPrice,
        };
      }),
    );
  }

  async create(userId: string, symbol: string, targetPrice: number, direction: string): Promise<PriceAlert> {
    const { data, error } = await supabase()
      .from('price_alerts')
      .insert([{ user_id: userId, symbol, target_price: targetPrice, direction }])
      .select('*, companies(name)')
      .single();

    if (error) {
      if (error.code === '23503') throw new NotFoundException(`Company ${symbol} not found`);
      throw new InternalServerErrorException('Failed to create alert');
    }
    
    // Instantly run the price checker for this user to trigger the alert immediately if the condition is already met
    await this.checkAll(userId);

    const latestPrice = await this.quoteModel.getLatestPrice(symbol);
    
    // Evaluate locally so the returned object accurately reflects if it just triggered
    const isTriggered = latestPrice !== null && this.check({ targetPrice, direction }, latestPrice);

    return {
      id: data.id,
      symbol: data.symbol,
      name: data.companies?.name || null,
      targetPrice: Number(data.target_price),
      direction: data.direction,
      triggered: isTriggered,
      triggeredAt: isTriggered ? new Date().toISOString() : data.triggered_at,
      read: data.read,
      createdAt: data.created_at,
      lastPrice: latestPrice,
    };
  }


  async delete(userId: string, id: number): Promise<void> {
    const { data: existing } = await supabase().from('price_alerts').select('user_id').eq('id', id).single();
    if (!existing) throw new NotFoundException('Alert not found');
    if (existing.user_id !== userId) throw new UnauthorizedException('Unauthorized to delete this alert');

    const { error } = await supabase().from('price_alerts').delete().eq('id', id);
    if (error) throw new InternalServerErrorException('Failed to delete alert');
  }

  async markRead(userId: string, id: number): Promise<void> {
    const { data: existing } = await supabase().from('price_alerts').select('user_id').eq('id', id).single();
    if (!existing) throw new NotFoundException('Alert not found');
    if (existing.user_id !== userId) throw new UnauthorizedException('Unauthorized to modify this alert');

    const { error } = await supabase().from('price_alerts').update({ read: true }).eq('id', id);
    if (error) throw new InternalServerErrorException('Failed to mark alert as read');
  }

  async countUnread(userId: string): Promise<number> {
    const { count, error } = await supabase()
      .from('price_alerts')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('triggered', true)
      .eq('read', false);

    if (error) throw new InternalServerErrorException('Failed to count unread alerts');
    return count || 0;
  }

  check(alert: Pick<PriceAlert, 'targetPrice' | 'direction'>, price: number): boolean {
    if (alert.direction === 'above') return price >= alert.targetPrice;
    if (alert.direction === 'below') return price <= alert.targetPrice;
    return false;
  }

  async checkAll(userId?: string): Promise<number> {
    // 1. Fetch untriggered alerts
    let query = supabase().from('price_alerts').select('id, symbol, target_price, direction').eq('triggered', false);
    if (userId) query = query.eq('user_id', userId);
    
    const { data: untriggered, error } = await query;
    if (error) throw new InternalServerErrorException('Failed to fetch untriggered alerts');
    if (!untriggered || untriggered.length === 0) return 0;

    let triggerCount = 0;

    // 2. Check each one against the latest price
    for (const alert of untriggered) {
      const currentPrice = await this.quoteModel.getLatestPrice(alert.symbol);
      if (currentPrice === null) continue;

      const isTriggered = this.check(
        { targetPrice: Number(alert.target_price), direction: alert.direction },
        currentPrice
      );

      // 3. Update the database if it crossed the threshold
      if (isTriggered) {
        await supabase()
          .from('price_alerts')
          .update({
            triggered: true,
            triggered_at: new Date().toISOString(),
            read: false
          })
          .eq('id', alert.id);
        triggerCount++;
      }
    }

    return triggerCount;
  }
}
