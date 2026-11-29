import type { ComplaintCategory, Priority } from '../data/mockComplaints';

export type ReportClassification = {
  category: ComplaintCategory;
  severity: number;
  priority: Priority;
  summary: string;
  confidence: number;
};

const rules: Array<{ category: ComplaintCategory; words: string[] }> = [
  { category: 'Potholes', words: ['pothole', 'crack', 'road damage', 'cave in', 'cave-in', 'broken road', 'road surface'] },
  { category: 'Water Leakage', words: ['water leak', 'pipeline', 'pipe burst', 'water supply', 'flooding', 'contaminated water', 'tanker'] },
  { category: 'Streetlights', words: ['streetlight', 'street light', 'lamp post', 'electric pole', 'dark street', 'exposed wire'] },
  { category: 'Sewage', words: ['sewage', 'drain', 'manhole', 'drainage', 'waste water', 'overflowing drain'] },
  { category: 'Illegal Parking', words: ['illegal parking', 'parked vehicle', 'footpath parking', 'no parking', 'blocked lane'] },
  { category: 'Public Safety', words: ['accident', 'danger', 'unsafe', 'emergency', 'crime', 'stray dog', 'school zone', 'falling'] },
  { category: 'Garbage', words: ['garbage', 'waste', 'trash', 'dumped', 'rubbish', 'bin', 'litter', 'burning'] },
];

const criticalWords = ['emergency', 'accident', 'injury', 'hospital', 'fire', 'electrocution', 'collapsed', 'cave in', 'cave-in', 'contaminated', 'overflowing', 'flood'];
const highWords = ['dangerous', 'unsafe', 'urgent', 'blocked', 'leak', 'broken', 'dark', 'health hazard'];

export function classifyReport(title: string, description: string, selectedCategory: ComplaintCategory, selectedPriority: Priority): ReportClassification {
  const text = `${title} ${description}`.toLowerCase();
  const scored = rules.map(rule => ({ ...rule, score: rule.words.filter(word => text.includes(word)).length }));
  const best = scored.sort((left, right) => right.score - left.score)[0];
  const category = best?.score ? best.category : selectedCategory;
  const severity = criticalWords.some(word => text.includes(word)) ? 4 : highWords.some(word => text.includes(word)) ? 3 : selectedPriority === 'Critical' ? 4 : selectedPriority === 'High' ? 3 : selectedPriority === 'Low' ? 1 : 2;
  const priority = (['Low', 'Medium', 'High', 'Critical'] as Priority[])[severity - 1];
  const confidence = best?.score ? Math.min(0.95, 0.55 + best.score * 0.12) : 0.35;
  return { category, severity, priority, confidence, summary: `Local civic classifier: ${category} · ${priority} priority.` };
}
