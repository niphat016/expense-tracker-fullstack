# Spendly World – ชุดโมเดล .glb (ที่มาและ animation clips)

วางโฟลเดอร์นี้ที่ `public/assets/world/models/` (คงโครงสร้างโฟลเดอร์ไว้ รวมถึง `Textures/` ในแต่ละโฟลเดอร์ เพราะโมเดล Kenney อ้างถึง Textures/colormap.png)

## characters/
| ไฟล์ | ที่มา | Animation clips ที่ใช้ได้ | หมายเหตุ |
|---|---|---|---|
| knight.glb, mage.glb, rogue.glb, rogue-hooded.glb, barbarian.glb | KayKit Adventurers 1.0 (CC0) | Idle, Walking_A/B/C, Running_A/B, Cheer, Interact, PickUp, Use_Item, Sit_Chair_Idle, ... (76 clips) | ไฟล์ละ ~3.5MB ควรเลือกใช้แค่ 1-2 ตัวในเกมจริง |
| fox.glb | glTF Sample Assets (Khronos) | Survey (=idle), Walk, Run | ใช้เป็น "คู่หู"; โมเดล CC0 แต่ animation เป็น CC-BY 4.0 ต้องให้เครดิต: tomkranis |
| robot.glb | three.js examples (CC0, Tomás Laulhé) | Idle, Walking, Running, Wave, ThumbsUp, Dance, Jump, Yes, No, Sitting | ตัวการ์ตูนน่ารัก เหมาะเป็นตัวผู้เล่นหรือผู้ช่วย |

## buildings/  nature/  props/  (Kenney, MIT/CC0)
- buildings/building-small-a..d.glb : บ้านหลังเล็ก 4 แบบ
- nature/grass-trees.glb, grass-trees-tall.glb : "แปลงหญ้าพร้อมต้นไม้" เป็นแผ่นตาราง (tile) ไม่ใช่ต้นเดี่ยว
- nature/grass.glb : แผ่นหญ้าเปล่า
- props/pavement-fountain.glb : น้ำพุ, pavement.glb : พื้นปูหิน, road-straight-lightposts.glb : ถนนพร้อมเสาไฟ

## สิ่งที่ยังไม่มีในชุดนี้
ต้นไม้เดี่ยว, กังหันลม, ท่าเรือ/เรือใบ, ภูเขา, หิน, ดอกไม้ -> ต้องโหลดจาก kenney.nl (Nature Kit, Pirate Kit, Fantasy Town Kit) เอง

## License
ดู _licenses/ (KayKit = CC0, Kenney Starter Kit = MIT) / Fox animation = CC-BY 4.0 (tomkranis)
