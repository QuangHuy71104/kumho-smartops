import type { DriverCompliance } from "../_lib/compliance";
import styles from "../page.module.css";

export default function DriverComplianceReport({ score }: { score: DriverCompliance }) {
  return <section className={styles.compliance} aria-labelledby="driver-compliance-title">
    <div className={styles.complianceSummary}>
      <div>
        <h3 id="driver-compliance-title">Tuân thủ tháng {score.month.slice(5)}/{score.month.slice(0, 4)}</h3>
        <p>{score.marked} ca đã chấm · {score.pending} ca đã kết thúc chờ chấm · {score.leave} ca nghỉ phép</p>
      </div>
      <strong>{score.total === null ? "Chưa đủ dữ liệu" : `${score.total}/100`}</strong>
    </div>
    <ul className={styles.complianceCriteria}>
      {score.criteria.map(({ label, detail, rule, points, max }) => <li key={label}>
        <div>
          <strong>{label}</strong>
          <small>{points === null ? "Chưa có ca đã chấm." : detail} {rule}</small>
        </div>
        <span>{points === null ? "—" : points}/{max}</span>
      </li>)}
    </ul>
    <p>Mỗi tiêu chí được làm tròn đến điểm nguyên trước khi cộng. Chấm công tính theo tháng bắt đầu ca, với các ca đã kết thúc và đã ghi có mặt hoặc vắng.</p>
  </section>;
}
