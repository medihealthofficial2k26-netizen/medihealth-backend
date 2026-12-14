import { DeepPartial, ObjectLiteral, Repository } from 'typeorm';
import { Medicine } from '../../modules/catalog/entities/medicine.entity';
import { MedicineImage } from '../../modules/catalog/entities/medicine-image.entity';

export async function upsertPrimaryMedicineImage(
  imageRepository: Repository<MedicineImage>,
  medicine: Medicine,
  imageUrl?: string | null,
): Promise<void> {
  const trimmed = imageUrl?.trim();
  if (!trimmed) return;

  let primary = await imageRepository.findOne({
    where: { medicine: { id: medicine.id }, isPrimary: true },
  });

  if (primary) {
    primary.imageUrl = trimmed;
    await imageRepository.save(primary);
    return;
  }

  primary = imageRepository.create({
    medicine,
    imageUrl: trimmed,
    isPrimary: true,
  });
  await imageRepository.save(primary);
}

export async function getPrimaryMedicineImageMap(
  imageRepository: Repository<MedicineImage>,
  medicineIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (medicineIds.length === 0) return map;

  const rows = await imageRepository
    .createQueryBuilder('img')
    .select('img.medicine_id', 'medicineId')
    .addSelect('img.image_url', 'imageUrl')
    .addSelect('img.is_primary', 'isPrimary')
    .where('img.medicine_id IN (:...medicineIds)', { medicineIds })
    .orderBy('img.is_primary', 'DESC')
    .addOrderBy('img.created_at', 'DESC')
    .getRawMany();

  for (const row of rows) {
    if (row.medicineId && row.imageUrl && !map.has(row.medicineId)) {
      map.set(row.medicineId, row.imageUrl);
    }
  }
  return map;
}

export async function resolveOrCreateNamedEntity<T extends ObjectLiteral & { name: string }>(
  repo: Repository<T>,
  name?: string,
  extraDefaults?: Partial<T>,
): Promise<T | undefined> {
  const trimmed = name?.trim();
  if (!trimmed) return undefined;

  let entity = await repo
    .createQueryBuilder('e')
    .where('LOWER(e.name) = LOWER(:name)', { name: trimmed })
    .getOne();

  if (!entity) {
    const created = repo.create({ ...(extraDefaults || {}), name: trimmed } as DeepPartial<T>);
    entity = await repo.save(created);
  }
  return entity;
}

export function resolveMedicineCategoryLabel(medicine: {
  therapeuticClass?: { name?: string } | null;
  name?: string;
  description?: string;
  composition?: { name?: string } | null;
}): string {
  if (medicine.therapeuticClass?.name) {
    return medicine.therapeuticClass.name;
  }
  const haystack = `${medicine.name || ''} ${medicine.composition?.name || ''} ${medicine.description || ''}`.toLowerCase();
  if (/antibiotic|azithro|amoxy|cefixime|cipro/.test(haystack)) return 'Antibiotics';
  if (/fever|pain|paracetamol|ibuprofen|analgesic|dolo|crocin/.test(haystack)) return 'Pain & Fever';
  if (/hypertension|heart|cardiac|telmisartan|amlodipine|atorvastatin/.test(haystack)) return 'Cardiac Care';
  if (/allerg|montelukast|cetirizine|rhinitis|asthma|cough|inhaler/.test(haystack)) return 'Allergy & Respiratory';
  if (/gastro|acid|pantoprazole|omeprazole|domperidone|pan-d|digestion/.test(haystack)) return 'Digestive Care';
  if (/diabet|metformin|insulin|glimepiride/.test(haystack)) return 'Diabetes Care';
  if (/vitamin|calcium|iron|zinc|supplement/.test(haystack)) return 'Vitamins & Supplements';
  return 'General Medicine';
}
