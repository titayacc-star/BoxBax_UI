export interface Book {
  isbn: string;
  title: string;
  author: string;
  coverColor: string;
  weight: number;
  dimensions: { l: number; w: number; h: number };
}

export interface TourStop {
  id: string;
  stopNumber: number;
  shelfAddress: string;
  isbn: string;
  title: string;
  author: string;
  coverColor: string;
  qty: number;
  direction: 'straight' | 'left' | 'right' | 'turn-back';
  status: 'pending' | 'picked' | 'short-missing' | 'short-damaged';
  scannedShelf: boolean;
  scannedIsbn: boolean;
}

export interface PickTour {
  id: string;
  waveNumber: string;
  stopCount: number;
  lineCount: number;
  status: 'pending' | 'in_progress' | 'complete';
  dropZone: string;
  cutoffTime?: string;
  completedAt?: string;
  stops: TourStop[];
}

export interface Tote {
  id: string;
  barcode: string;
  status: 'available' | 'in_use' | 'picked' | 'at_pack_queue';
}

export interface OrderLine {
  isbn: string;
  title: string;
  author: string;
  coverColor: string;
  qty: number;
  scannedQty: number;
  weight: number;
}

export interface PackOrder {
  orderId: string;
  customer: string;
  channel: string;
  toteBarcode: string;
  lines: OrderLine[];
  requiresGiftWrap: boolean;
  status: 'at_pack_queue' | 'verifying' | 'cartonized' | 'weighed' | 'labeled' | 'packed';
  arrivedAt: string; // e.g. '09:12 AM'
}

export interface PackedRecord {
  orderId: string;
  customer: string;
  channel: string;
  toteBarcode: string;
  lineCount: number;
  trackingNumber: string;
  cartonSize: string;
  weight: number;
  requiresGiftWrap: boolean;
  packedAt: string;
  status?: 'Packed' | 'Investigate';
  damageReason?: string;
  damageRemark?: string;
}

export const PACKED_HISTORY: PackedRecord[] = [
  { orderId: 'ORD-20260517-098', customer: 'Somying Pradit', channel: 'Admin', toteBarcode: 'TOTE-011', lineCount: 2, trackingNumber: 'TH7788001234', cartonSize: 'S', weight: 0.82, requiresGiftWrap: false, packedAt: '8:14 AM' },
  { orderId: 'ORD-20260517-097', customer: 'Krit Thamkul', channel: 'Admin', toteBarcode: 'TOTE-010', lineCount: 3, trackingNumber: 'TH7788001190', cartonSize: 'M', weight: 1.35, requiresGiftWrap: true, packedAt: '8:41 AM' },
  { orderId: 'ORD-20260517-096', customer: 'Noi Chanpen', channel: 'Admin', toteBarcode: 'TOTE-009', lineCount: 1, trackingNumber: 'TH7788001155', cartonSize: 'S', weight: 0.48, requiresGiftWrap: false, packedAt: '9:03 AM' },
  { orderId: 'ORD-20260517-095', customer: 'Wirut Meechai', channel: 'Admin', toteBarcode: 'TOTE-008', lineCount: 4, trackingNumber: 'TH7788001088', cartonSize: 'L', weight: 2.10, requiresGiftWrap: false, packedAt: '9:27 AM' },
];

export interface WaveCard {
  id: string;
  waveNumber: string;
  orderCount: number;
  lineCount: number;
  pickers: string[];
  progress: number;
  slaRisk: 'low' | 'medium' | 'high';
  column: 'Building' | 'Picking' | 'Packing' | 'Complete';
}

export interface OrderStatusHistory {
  status: Order['status'];
  changedAt: string;
  changedBy: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customer: string;
  channel: 'Admin';
  tourId?: string;
  lines: number;
  value: number;
  status: 'released' | 'picking' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
  releasedAt: string;
  updatedAt: string;
  wave: string;
  carrier: string;
  address?: string;
  statusHistory: OrderStatusHistory[];
}

export const BOOKS: Book[] = [
  { isbn: '9780385333498', title: 'The Hitchhiker\'s Guide to the Galaxy', author: 'Douglas Adams', coverColor: '#3B82F6', weight: 0.35, dimensions: { l: 20, w: 13, h: 2 } },
  { isbn: '9780743273565', title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', coverColor: '#10B981', weight: 0.28, dimensions: { l: 21, w: 14, h: 2 } },
  { isbn: '9780062315007', title: 'The Alchemist', author: 'Paulo Coelho', coverColor: '#F59E0B', weight: 0.32, dimensions: { l: 21, w: 14, h: 2 } },
  { isbn: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', coverColor: '#EC4899', weight: 0.40, dimensions: { l: 20, w: 13, h: 2.5 } },
  { isbn: '9780307277671', title: 'No Country for Old Men', author: 'Cormac McCarthy', coverColor: '#6B7280', weight: 0.38, dimensions: { l: 21, w: 14, h: 2 } },
  { isbn: '9780156012195', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', coverColor: '#8B5CF6', weight: 0.22, dimensions: { l: 18, w: 12, h: 1.5 } },
  { isbn: '9780525559474', title: 'The Midnight Library', author: 'Matt Haig', coverColor: '#0EA5E9', weight: 0.36, dimensions: { l: 21, w: 14, h: 2.5 } },
  { isbn: '9780593311776', title: 'Atomic Habits', author: 'James Clear', coverColor: '#F97316', weight: 0.42, dimensions: { l: 21, w: 14, h: 2.5 } },
];

export const TOTES: Tote[] = [
  { id: 'T001', barcode: 'TOTE-001', status: 'available' },
  { id: 'T002', barcode: 'TOTE-002', status: 'available' },
  { id: 'T003', barcode: 'TOTE-003', status: 'picked' },
  { id: 'T004', barcode: 'TOTE-004', status: 'at_pack_queue' },
  { id: 'T005', barcode: 'TOTE-005', status: 'in_use' },
];

export const PICK_TOURS: PickTour[] = [
  {
    id: 'TOUR-001',
    waveNumber: 'W-2026-0517-01',
    stopCount: 6,
    lineCount: 8,
    status: 'pending',
    dropZone: 'PACK-ZONE-A',
    cutoffTime: '14:30',
    stops: [
      { id: 's1', stopNumber: 1, shelfAddress: 'A01-B03-S02-P04', isbn: '9780385333498', title: 'The Hitchhiker\'s Guide to the Galaxy', author: 'Douglas Adams', coverColor: '#3B82F6', qty: 2, direction: 'straight', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's2', stopNumber: 2, shelfAddress: 'A01-B05-S01-P02', isbn: '9780743273565', title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', coverColor: '#10B981', qty: 1, direction: 'left', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's3', stopNumber: 3, shelfAddress: 'A02-B02-S03-P06', isbn: '9780062315007', title: 'The Alchemist', author: 'Paulo Coelho', coverColor: '#F59E0B', qty: 1, direction: 'right', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's4', stopNumber: 4, shelfAddress: 'A03-B01-S04-P01', isbn: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', coverColor: '#EC4899', qty: 2, direction: 'straight', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's5', stopNumber: 5, shelfAddress: 'A03-B04-S02-P03', isbn: '9780156012195', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', coverColor: '#8B5CF6', qty: 1, direction: 'left', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's6', stopNumber: 6, shelfAddress: 'A04-B02-S01-P05', isbn: '9780525559474', title: 'The Midnight Library', author: 'Matt Haig', coverColor: '#0EA5E9', qty: 1, direction: 'right', status: 'pending', scannedShelf: false, scannedIsbn: false },
    ],
  },
  {
    id: 'TOUR-002',
    waveNumber: 'W-2026-0517-01',
    stopCount: 4,
    lineCount: 5,
    status: 'pending',
    dropZone: 'PACK-ZONE-B',
    cutoffTime: '15:00',
    stops: [
      { id: 's7', stopNumber: 1, shelfAddress: 'B01-B02-S03-P04', isbn: '9780307277671', title: 'No Country for Old Men', author: 'Cormac McCarthy', coverColor: '#6B7280', qty: 2, direction: 'straight', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's8', stopNumber: 2, shelfAddress: 'B02-B01-S01-P02', isbn: '9780593311776', title: 'Atomic Habits', author: 'James Clear', coverColor: '#F97316', qty: 2, direction: 'right', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's9', stopNumber: 3, shelfAddress: 'B02-B03-S02-P01', isbn: '9780385333498', title: 'The Hitchhiker\'s Guide to the Galaxy', author: 'Douglas Adams', coverColor: '#3B82F6', qty: 1, direction: 'left', status: 'pending', scannedShelf: false, scannedIsbn: false },
      { id: 's10', stopNumber: 4, shelfAddress: 'B03-B01-S04-P03', isbn: '9780062315007', title: 'The Alchemist', author: 'Paulo Coelho', coverColor: '#F59E0B', qty: 1, direction: 'turn-back', status: 'pending', scannedShelf: false, scannedIsbn: false },
    ],
  },
  {
    id: 'TOUR-003',
    waveNumber: 'W-2026-0516-03',
    stopCount: 3,
    lineCount: 4,
    status: 'complete',
    dropZone: 'PACK-ZONE-A',
    cutoffTime: '12:00',
    completedAt: '9:45 AM',
    stops: [
      { id: 's11', stopNumber: 1, shelfAddress: 'A01-B01-S01-P01', isbn: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', coverColor: '#EC4899', qty: 1, direction: 'straight', status: 'picked', scannedShelf: true, scannedIsbn: true },
      { id: 's12', stopNumber: 2, shelfAddress: 'A02-B02-S03-P02', isbn: '9780156012195', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', coverColor: '#8B5CF6', qty: 2, direction: 'left', status: 'picked', scannedShelf: true, scannedIsbn: true },
      { id: 's13', stopNumber: 3, shelfAddress: 'A03-B01-S02-P04', isbn: '9780525559474', title: 'The Midnight Library', author: 'Matt Haig', coverColor: '#0EA5E9', qty: 1, direction: 'right', status: 'picked', scannedShelf: true, scannedIsbn: true },
    ],
  },
  {
    id: 'TOUR-004',
    waveNumber: 'W-2026-0516-03',
    stopCount: 5,
    lineCount: 6,
    status: 'complete',
    dropZone: 'PACK-ZONE-B',
    cutoffTime: '13:30',
    completedAt: '11:20 AM',
    stops: [
      { id: 's14', stopNumber: 1, shelfAddress: 'C01-B03-S01-P02', isbn: '9780307277671', title: 'No Country for Old Men', author: 'Cormac McCarthy', coverColor: '#6B7280', qty: 1, direction: 'straight', status: 'picked', scannedShelf: true, scannedIsbn: true },
      { id: 's15', stopNumber: 2, shelfAddress: 'C02-B01-S02-P01', isbn: '9780593311776', title: 'Atomic Habits', author: 'James Clear', coverColor: '#F97316', qty: 2, direction: 'right', status: 'picked', scannedShelf: true, scannedIsbn: true },
      { id: 's16', stopNumber: 3, shelfAddress: 'C02-B04-S01-P03', isbn: '9780385333498', title: "The Hitchhiker's Guide to the Galaxy", author: 'Douglas Adams', coverColor: '#3B82F6', qty: 1, direction: 'straight', status: 'short-missing', scannedShelf: true, scannedIsbn: false },
      { id: 's17', stopNumber: 4, shelfAddress: 'C03-B02-S03-P05', isbn: '9780062315007', title: 'The Alchemist', author: 'Paulo Coelho', coverColor: '#F59E0B', qty: 1, direction: 'left', status: 'picked', scannedShelf: true, scannedIsbn: true },
      { id: 's18', stopNumber: 5, shelfAddress: 'C04-B01-S04-P02', isbn: '9780743273565', title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', coverColor: '#10B981', qty: 1, direction: 'right', status: 'picked', scannedShelf: true, scannedIsbn: true },
    ],
  },
];

export const PACK_QUEUE: PackOrder[] = [
  // ── Multi-order tote: TOTE-007 carries 3 separate orders ──
  {
    orderId: 'ORD-20260517-010',
    customer: 'Kannika Boonlert',
    channel: 'Admin',
    toteBarcode: 'TOTE-007',
    requiresGiftWrap: false,
    status: 'at_pack_queue',
    arrivedAt: '9:32 AM',
    lines: [
      { isbn: '9780385333498', title: 'The Hitchhiker\'s Guide to the Galaxy', author: 'Douglas Adams', coverColor: '#3B82F6', qty: 1, scannedQty: 0, weight: 0.35 },
      { isbn: '9780062315007', title: 'The Alchemist', author: 'Paulo Coelho', coverColor: '#F59E0B', qty: 1, scannedQty: 0, weight: 0.32 },
    ],
  },
  {
    orderId: 'ORD-20260517-011',
    customer: 'Preecha Moonkham',
    channel: 'Admin',
    toteBarcode: 'TOTE-007',
    requiresGiftWrap: true,
    status: 'at_pack_queue',
    arrivedAt: '9:32 AM',
    lines: [
      { isbn: '9780156012195', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', coverColor: '#8B5CF6', qty: 2, scannedQty: 0, weight: 0.22 },
    ],
  },
  {
    orderId: 'ORD-20260517-012',
    customer: 'Teerasak Nakorn',
    channel: 'Admin',
    toteBarcode: 'TOTE-007',
    requiresGiftWrap: false,
    status: 'at_pack_queue',
    arrivedAt: '9:32 AM',
    lines: [
      { isbn: '9780593311776', title: 'Atomic Habits', author: 'James Clear', coverColor: '#F97316', qty: 1, scannedQty: 0, weight: 0.42 },
      { isbn: '9780743273565', title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', coverColor: '#10B981', qty: 1, scannedQty: 0, weight: 0.28 },
      { isbn: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', coverColor: '#EC4899', qty: 1, scannedQty: 0, weight: 0.40 },
    ],
  },
];

export const WAVE_CARDS: WaveCard[] = [
  { id: 'W001', waveNumber: 'W-0517-01', orderCount: 14, lineCount: 22, pickers: ['picker1', 'picker2'], progress: 65, slaRisk: 'low', column: 'Picking' },
  { id: 'W002', waveNumber: 'W-0517-02', orderCount: 8, lineCount: 11, pickers: ['picker3'], progress: 20, slaRisk: 'medium', column: 'Building' },
  { id: 'W003', waveNumber: 'W-0517-03', orderCount: 6, lineCount: 9, pickers: ['picker1'], progress: 90, slaRisk: 'low', column: 'Packing' },
  { id: 'W004', waveNumber: 'W-0516-04', orderCount: 20, lineCount: 31, pickers: ['picker2', 'picker3'], progress: 100, slaRisk: 'low', column: 'Complete' },
];

export const ORDERS: Order[] = [
  { id: '001', orderNumber: 'ORD-20260517-001', customer: 'Somchai Jaidee', channel: 'Admin', lines: 2, value: 890, status: 'picking', releasedAt: '08:15', updatedAt: '2026-05-17 09:32', wave: 'W-0517-01', carrier: 'Flash Express', tourId: 'TOUR-001', address: '42/5 Sukhumvit Soi 11, Khlong Toei Nuea, Watthana, Bangkok 10110', statusHistory: [
    { status: 'released', changedAt: '2026-05-17 08:15', changedBy: 'System' },
    { status: 'picking', changedAt: '2026-05-17 09:32', changedBy: 'Somsak Thongdee', note: 'Assigned to wave W-0517-01' },
  ]},
  { id: '002', orderNumber: 'ORD-20260517-002', customer: 'Nattaporn Srisuk', channel: 'Admin', lines: 2, value: 1240, status: 'packed', releasedAt: '08:20', updatedAt: '2026-05-17 11:05', wave: 'W-0517-01', carrier: 'Kerry Express', address: '88 Ratchadaphisek Rd, Lat Yao, Chatuchak, Bangkok 10900', statusHistory: [
    { status: 'released', changedAt: '2026-05-17 08:20', changedBy: 'System' },
    { status: 'picking', changedAt: '2026-05-17 09:35', changedBy: 'Noi Kaewsai' },
    { status: 'packed', changedAt: '2026-05-17 11:05', changedBy: 'Malee Srisuk', note: 'Carton M used' },
  ]},
  { id: '003', orderNumber: 'ORD-20260517-003', customer: 'Wirut Phongpan', channel: 'Admin', lines: 1, value: 450, status: 'packed', releasedAt: '08:30', updatedAt: '2026-05-17 10:48', wave: 'W-0517-01', carrier: 'J&T Express', address: '15 Nawamin Rd, Bueng Kum, Bangkok 10240', statusHistory: [
    { status: 'released', changedAt: '2026-05-17 08:30', changedBy: 'System' },
    { status: 'picking', changedAt: '2026-05-17 09:40', changedBy: 'Dam Somboon' },
    { status: 'packed', changedAt: '2026-05-17 10:48', changedBy: 'Krit Wannachai' },
  ]},
  { id: '004', orderNumber: 'ORD-20260517-004', customer: 'Kannika Boonlert', channel: 'Admin', lines: 3, value: 1680, status: 'released', releasedAt: '09:00', updatedAt: '2026-05-17 09:00', wave: '-', carrier: 'Flash Express', address: '99/1 Chaengwattana Rd, Pak Kret, Nonthaburi 11120', statusHistory: [
    { status: 'released', changedAt: '2026-05-17 09:00', changedBy: 'System', note: 'Imported from Line shop' },
  ]},
  { id: '005', orderNumber: 'ORD-20260517-005', customer: 'Preecha Moonkham', channel: 'Admin', lines: 1, value: 320, status: 'shipped', releasedAt: '07:45', updatedAt: '2026-05-17 13:20', wave: 'W-0516-04', carrier: 'Kerry Express', address: '213 Rama IX Rd, Huai Khwang, Bangkok 10310', statusHistory: [
    { status: 'released', changedAt: '2026-05-16 07:45', changedBy: 'System' },
    { status: 'picking', changedAt: '2026-05-16 08:10', changedBy: 'Somsak Thongdee' },
    { status: 'packed', changedAt: '2026-05-16 09:30', changedBy: 'Malee Srisuk' },
    { status: 'shipped', changedAt: '2026-05-17 13:20', changedBy: 'System', note: 'Tracking: TH7788001234' },
  ]},
  { id: '006', orderNumber: 'ORD-20260517-006', customer: 'Apinya Watcharaporn', channel: 'Admin', lines: 4, value: 2100, status: 'delivered', releasedAt: '07:30', updatedAt: '2026-05-17 15:45', wave: 'W-0516-04', carrier: 'Flash Express', address: '330 Phahonyothin Rd, Sam Sen Nai, Phaya Thai, Bangkok 10400', statusHistory: [
    { status: 'released', changedAt: '2026-05-16 07:30', changedBy: 'System' },
    { status: 'picking', changedAt: '2026-05-16 08:00', changedBy: 'Noi Kaewsai' },
    { status: 'packed', changedAt: '2026-05-16 09:15', changedBy: 'Krit Wannachai' },
    { status: 'shipped', changedAt: '2026-05-16 14:00', changedBy: 'System', note: 'Tracking: TH7788005678' },
    { status: 'delivered', changedAt: '2026-05-17 15:45', changedBy: 'System', note: 'Signed by recipient' },
  ]},
  { id: '007', orderNumber: 'ORD-20260517-007', customer: 'Teerasak Nakorn', channel: 'Admin', lines: 2, value: 760, status: 'released', releasedAt: '09:10', updatedAt: '2026-05-17 09:10', wave: '-', carrier: 'Thai Post EMS', address: '5/7 Lat Phrao Rd, Wang Thonglang, Bangkok 10310', statusHistory: [
    { status: 'released', changedAt: '2026-05-17 09:10', changedBy: 'Wanchai Phutorn', note: 'Manual entry by admin' },
  ]},
  { id: '008', orderNumber: 'ORD-20260517-008', customer: 'Malee Siriporn', channel: 'Admin', lines: 1, value: 290, status: 'cancelled', releasedAt: '09:15', updatedAt: '2026-05-17 09:45', wave: '-', carrier: '-', address: '77 Si Ayutthaya Rd, Thanon Phaya Thai, Ratchathewi, Bangkok 10400', statusHistory: [
    { status: 'released', changedAt: '2026-05-17 09:15', changedBy: 'System' },
    { status: 'cancelled', changedAt: '2026-05-17 09:45', changedBy: 'System', note: 'Cancelled by customer via Lazada' },
  ]},
];

export const CARTONS = [
  { id: 'S', name: 'Carton S', dimensions: '20×15×8 cm', tare: 0.15, maxWeight: 2, fillRate: 0 },
  { id: 'M', name: 'Carton M', dimensions: '32×24×8 cm', tare: 0.20, maxWeight: 4, fillRate: 0 },
  { id: 'L', name: 'Carton L', dimensions: '40×30×15 cm', tare: 0.30, maxWeight: 8, fillRate: 0 },
  { id: 'XL', name: 'Carton XL', dimensions: '50×40×20 cm', tare: 0.45, maxWeight: 15, fillRate: 0 },
];

export const USERS = [
  { id: 'U001', username: 'picker1', displayName: 'Somsak Thongdee', role: 'Picker', zone: 'Zone A', lastLogin: '2026-05-17 08:01', active: true },
  { id: 'U002', username: 'picker2', displayName: 'Noi Kaewsai', role: 'Picker', zone: 'Zone B', lastLogin: '2026-05-17 08:05', active: true },
  { id: 'U003', username: 'picker3', displayName: 'Dam Somboon', role: 'Picker', zone: 'Zone A', lastLogin: '2026-05-17 08:00', active: true },
  { id: 'U004', username: 'packer1', displayName: 'Malee Srisuk', role: 'Packer', zone: 'Pack A', lastLogin: '2026-05-17 07:55', active: true },
  { id: 'U005', username: 'packer2', displayName: 'Krit Wannachai', role: 'Packer', zone: 'Pack B', lastLogin: '2026-05-17 07:58', active: true },
  { id: 'U006', username: 'supervisor1', displayName: 'Prasit Laosri', role: 'Supervisor', zone: 'All', lastLogin: '2026-05-17 07:45', active: true },
  { id: 'U007', username: 'admin1', displayName: 'Wanchai Phutorn', role: 'Admin', zone: 'All', lastLogin: '2026-05-16 18:30', active: true },
  { id: 'U008', username: 'picker4', displayName: 'Lek Buranasiri', role: 'Picker', zone: 'Zone C', lastLogin: '2026-05-15 16:00', active: false },
];

export const CARRIERS_DATA = [
  { id: 'C001', name: 'Flash Express', accountId: 'FLE****2891', labelTemplate: 'flash_v2.zpl', cutoff: '16:00', active: true },
  { id: 'C002', name: 'Kerry Express', accountId: 'KER****5542', labelTemplate: 'kerry_v3.zpl', cutoff: '15:30', active: true },
  { id: 'C003', name: 'J&T Express', accountId: 'JNT****8831', labelTemplate: 'jnt_v1.zpl', cutoff: '14:00', active: true },
  { id: 'C004', name: 'Thai Post EMS', accountId: 'TPE****1120', labelTemplate: 'tpost_ems.zpl', cutoff: '12:00', active: true },
  { id: 'C005', name: 'Best Express', accountId: 'BST****6677', labelTemplate: 'best_v2.zpl', cutoff: '15:00', active: false },
  { id: 'C006', name: 'Ninja Van', accountId: 'NJV****3394', labelTemplate: 'ninja_v1.zpl', cutoff: '16:30', active: true },
];

export const INTEGRATIONS = [
  { id: 'oms', name: 'Order Management System', status: 'healthy', lastSuccess: '2 min ago', errors24h: 0, latencyP95: 45 },
  { id: 'tms', name: 'Transport Management System', status: 'healthy', lastSuccess: '5 min ago', errors24h: 2, latencyP95: 120 },
  { id: 'payment', name: 'Payment Gateway', status: 'degraded', lastSuccess: '8 min ago', errors24h: 5, latencyP95: 380 },
  { id: 'shopee', name: 'Shopee Marketplace', status: 'healthy', lastSuccess: '1 min ago', errors24h: 0, latencyP95: 88 },
  { id: 'lazada', name: 'Lazada Marketplace', status: 'healthy', lastSuccess: '3 min ago', errors24h: 0, latencyP95: 92 },
  { id: 'line', name: 'LINE Shopping', status: 'down', lastSuccess: '12 min ago', errors24h: 28, latencyP95: 0 },
];

export const AUDIT_LOGS = [
  { id: 'A001', timestamp: '2026-05-17 09:12:44', actor: 'supervisor1', action: 'APPROVE_WAVE', entity: 'Wave W-0517-01', details: 'Wave approved, 14 orders, 3 tours generated' },
  { id: 'A002', timestamp: '2026-05-17 09:05:12', actor: 'admin1', action: 'UPDATE_USER', entity: 'User picker4', details: 'Status changed: active → inactive' },
  { id: 'A003', timestamp: '2026-05-17 08:55:33', actor: 'supervisor1', action: 'RESOLVE_SHORTPICK', entity: 'Stop s5 Tour TOUR-001', details: 'Resolution: substitute approved' },
  { id: 'A004', timestamp: '2026-05-17 08:40:10', actor: 'admin1', action: 'UPDATE_ROUTING', entity: 'Routing Strategy', details: 'Changed: S-shape → ACO (applied next wave)' },
  { id: 'A005', timestamp: '2026-05-17 08:30:00', actor: 'packer1', action: 'REPORT_DAMAGE', entity: 'Order ORD-20260517-005', details: 'Reason: damaged in transit, escalated to supervisor' },
  { id: 'A006', timestamp: '2026-05-17 08:22:15', actor: 'supervisor1', action: 'SIGN_MANIFEST', entity: 'Manifest 2026-05-16 Flash', details: '18 shipments signed off' },
  { id: 'A007', timestamp: '2026-05-17 08:15:00', actor: 'admin1', action: 'ADD_CARRIER', entity: 'Carrier Ninja Van', details: 'New carrier added with label template ninja_v1.zpl' },
  { id: 'A008', timestamp: '2026-05-17 07:45:00', actor: 'supervisor1', action: 'CYCLE_COUNT', entity: 'Location A01-B03-S02-P04', details: 'Qty adjusted: 12 → 10, reason: damaged stock removed' },
];
