import { atom } from 'jotai';
import { nowSeoulIso, seoulMonthKey } from '@/shared/lib/date';

/** 달력이 보여 주는 달(`YYYY-MM`). 기본은 서울 기준 이번 달. */
export const calendarMonthAtom = atom(seoulMonthKey(nowSeoulIso()));
