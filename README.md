# 💰 Expense Tracker Full-Stack

ระบบบันทึกรายรับ-รายจ่ายแบบ Full-Stack พัฒนาขึ้นเพื่อฝึกฝนการเชื่อมโยงข้อมูลระหว่างหน้าเว็บ ตัวกลาง API และฐานข้อมูล

## 🛠️ เทคโนโลยีที่ใช้ (Tech Stack)
- **หน้าบ้าน (Frontend):** Angular (Standalone Components, Signals, HttpClient)
- **หลังบ้าน (Backend):** C# .NET Web API (RESTful API, ADO.NET / SqlClient)
- **ฐานข้อมูล (Database):** Microsoft SQL Server (Relational Tables & Stored Procedures)

## ✨ ความสามารถหลักของระบบ
- **Dashboard สรุปยอดเงิน:** คำนวณรายรับรวม รายจ่ายรวม และยอดเงินคงเหลือแบบเรียลไทม์
- **จัดการรายการ (CRUD):** เพิ่ม แก้ไข และลบรายการรายรับ-รายจ่ายได้ในหน้าเดียว
- **ช่องทางการจ่ายเงิน:** รองรับการบันทึกและแก้ไขช่องทางชำระเงิน (เงินสด, โอนจ่าย, บัตรเครดิต)
- **ค้นหาและกรองข้อมูล:** ค้นหาจากชื่อรายการและกรองตามหมวดหมู่ผ่าน API Query Parameters