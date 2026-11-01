// Feature 3: Listed Companies Directory · Owner: Tahmid
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

@Injectable()
export class CompanyModel {
  async findAll() {
    const { data, error } = await supabase()
      .from('companies')
      .select('*')
      .order('symbol');
    if (error) throw new InternalServerErrorException(error.message);
    return data;
  }
}
