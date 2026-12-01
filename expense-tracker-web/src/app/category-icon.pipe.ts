import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'categoryIcon',
  standalone: true
})
export class CategoryIconPipe implements PipeTransform {
  transform(categoryName: string, transType?: string): string {
    const name = (categoryName || '').toLowerCase();

    if (name.includes('เงินเดือน') || name.includes('เบี้ยเลี้ยง')) return 'banknote';
    if (name.includes('ฟรีแลนซ์') || name.includes('รายได้พิเศษ') || name.includes('พิเศษ')) return 'briefcase';
    if (name.includes('โอนเข้า') || name.includes('รับคืน')) return 'arrow-down-left';
    if (name.includes('อาหาร') || name.includes('เครื่องดื่ม')) return 'utensils';
    if (name.includes('เดินทาง') || name.includes('bts') || name.includes('mrt')) return 'train-front';
    if (name.includes('ที่พัก') || name.includes('บิล') || name.includes('สาธารณูปโภค')) return 'building-2';
    if (name.includes('ช้อปปิ้ง') || name.includes('ของใช้')) return 'shopping-bag';
    if (name.includes('เกม') || name.includes('ไอที')) return 'gamepad-2';
    if (name.includes('สุขภาพ') || name.includes('ยา') || name.includes('รักษา')) return 'heart-pulse';
    if (name.includes('คนใกล้ตัว') || name.includes('ของขวัญ') || name.includes('โอนให้')) return 'gift';
    if (name.includes('อื่นๆ') || name.includes('เบ็ดเตล็ด')) return 'ellipsis';

    return transType === 'INCOME' ? 'banknote' : 'ellipsis';
  }
}
