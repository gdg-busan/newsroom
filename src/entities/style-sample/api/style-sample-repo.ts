import { addDoc, collection, deleteDoc, doc, onSnapshot } from 'firebase/firestore';
import { nowSeoulIso } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';
import { type StyleSample, styleSampleSchema } from '../model/schema';

export function subscribeStyleSamples(
  onData: (samples: StyleSample[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    collection(getDb(), 'styleSamples'),
    (snap) => {
      try {
        onData(snap.docs.map((d) => styleSampleSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

export async function addStyleSample(sample: Pick<StyleSample, 'channel' | 'text'>): Promise<void> {
  await addDoc(collection(getDb(), 'styleSamples'), { ...sample, createdAt: nowSeoulIso() });
}

export function deleteStyleSample(id: string) {
  return deleteDoc(doc(getDb(), 'styleSamples', id));
}
