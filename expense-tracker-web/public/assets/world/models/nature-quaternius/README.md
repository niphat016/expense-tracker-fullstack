# Nature (Quaternius – Ultimate Stylized Nature) แปลงเป็น .glb แล้ว

แหล่งที่มา: โมเดล FBX ของ Quaternius "Ultimate Stylized Nature" (ปกติเผยแพร่แบบ CC0 ที่ quaternius.com)
ได้ไฟล์ผ่าน mirror บน GitHub (walterpalladino/godot-quaternius-ultimate-stylized-nature) แล้วแปลง FBX -> GLB เอง
ฝัง texture (ย่อเหลือ <=512px) ลงในไฟล์ ไม่ต้องมีโฟลเดอร์ Textures แยก
ใบไม้/ดอกไม้ใช้ alpha cutout (alphaMode MASK) + doubleSided

## ไฟล์
- ต้นไม้กลม: tree-round-a/b/c   (~0.7-0.9MB)
- เมเปิล (ใบแดงส้ม): tree-maple-a/b
- ต้นสน: tree-pine-a/b
- เบิร์ช: tree-birch
- พุ่มไม้: bush, bush-large, bush-flowers
- หิน: rock-a/b/c
- ดอกไม้: flowers-a/b/c
- หญ้า: grass-small

## หมายเหตุ
- ยังไม่ได้ตรวจด้วยการเรนเดอร์จริง (ทำได้แค่ตรวจโครงสร้างไฟล์) ถ้าสีหรือขนาดผิดปกติให้ดูใน gltf-viewer.donmccurdy.com
- ขนาดโมเดลไม่เท่ากัน ต้อง normalize ด้วย Box3 ตอนโหลด
- ควรยืนยัน license ที่ quaternius.com ก่อนปล่อยแอปจริง (repo mirror ไม่ได้ระบุ license ของ asset)
