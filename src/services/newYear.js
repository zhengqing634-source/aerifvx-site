// China Standard Time is UTC+8. Always use UTC fields on the shifted clock.
const offset = 8 * 3600000
export function holidayWindow(now = Date.now()) {
  const year = new Date(now + offset).getUTCFullYear()
  const end = Date.UTC(year, 0, 5) - offset
  return now < end
    ? { year, next: end }
    : { year: null, next: Date.UTC(year + 1, 0, 1) - offset }
}

export function newYearNotice(year) {
  return {
    id: 'new-year-' + year,
    date: year + '-01-01',
    category: '企业公告',
    year,
    title: year + ' 新年快乐',
    summary: '愿新年的第一束烟花，照亮你一直想走的路。',
    body: [
      '过去一年，有人第一次在这里开店，有人为第一位顾客打包交付，也有人在深夜告诉我们，哪个按钮还可以更好用。谢谢你们，让 AeRifvX 一点点长成今天的样子。',
      '新的一年，愿你的每一次尝试都有回应，每一份用心都被看见。忙碌之余，也别忘了给自己放个假，和在意的人好好吃顿饭。',
      '祝你和家人平安顺遂，新年快乐！',
      'AeRifvX 团队 · ' + year + ' 年元旦'
    ]
  }
}