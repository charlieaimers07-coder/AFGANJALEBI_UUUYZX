import { CategoryId } from '../types';

export interface World {
  id: Exclude<CategoryId, 'all'>;
  name: string;
  subjects: string;
  blurb: string;
}

export const WORLDS: World[] = [];
