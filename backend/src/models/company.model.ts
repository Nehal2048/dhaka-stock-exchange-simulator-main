// Feature 3: Listed Companies Directory · Owner: Tahmid
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

@Injectable()
export class CompanyModel {
  async findCompanies(search?: string, sector?: string) {
    // Query buildup using central config
    let query = supabase()
      .from('companies')
      .select('*'); // every column the directory table shows (category, EPS, NAV, ...)

    // Apply exact match for sector if provided
    if (sector) {
      query = query.eq('sector', sector);
    }

    // Apply case-insensitive search for symbol OR company name
    if (search) {
      query = query.or(`symbol.ilike.%${search}%,name.ilike.%${search}%`);
    }

    // Default sorting alphabetically by symbol
    query = query.order('symbol', { ascending: true });

    const { data, error } = await query;

    if (error) {
      console.error('Supabase query error:', error.message);
      throw new InternalServerErrorException('Failed to fetch companies from the database');
    }

    return data;
  }
}