@Entry
@ComponentV2
struct CampusCard {
  @Local kind: string = 'Overview'
  @Local compact: boolean = false
  @Local gpa: string = '—'
  @Local weighted: string = '—'
  @Local electricity: string = '—'
  @Local network: string = '—'
  @Local today: string = '—'
  @Local second: string = ''
  @Local third: string = ''
  @Local tomorrow: string = '—'

  @Builder
  metric(label: string, readValue: () => string, tint: string) {
    Column({ space: 5 }) {
      Text(label).width('100%').fontSize(11).fontColor('#647795')
      Text(readValue()).width('100%').minFontSize(10).maxFontSize(23).fontWeight(FontWeight.Bold).fontColor('#203D69').maxLines(1)
    }
    .layoutWeight(1)
    .padding({ left: 12, right: 8, top: 10, bottom: 10 })
    .backgroundColor(tint)
    .borderRadius(16)
  }

  @Builder
  compactMetric(label: string, readValue: () => string) {
    Column({ space: 1 }) {
      Text(label).fontSize(10).lineHeight(12).fontColor('#647795').maxLines(1)
      Text(readValue()).width('100%').textAlign(TextAlign.Center).lineHeight(19)
        .minFontSize(11).maxFontSize(16).fontWeight(FontWeight.Bold).fontColor('#203D69')
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .layoutWeight(1)
    .alignItems(HorizontalAlign.Center)
    .justifyContent(FlexAlign.Center)
  }

  @Builder
  line(readValue: () => string, accent: string = '#6B87E8') {
    Row({ space: 8 }) {
      Circle().width(6).height(6).fill(accent)
      Text(readValue()).layoutWeight(1).fontSize(12).fontColor('#263F65').maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
    }.width('100%').padding({ top: 3, bottom: 3 })
  }

  build() {
    Column({ space: 10 }) {
      if (this.kind === 'Combined' && this.compact) {
        Row({ space: 5 }) {
          this.compactMetric('绩点', () => this.gpa)
          Divider().vertical(true).height(22).color('#337B8DA9')
          this.compactMetric('电量（度）', () => this.electricity)
        }.width('100%').alignItems(VerticalAlign.Center)
      } else if (this.kind === 'Schedule' || this.kind === 'TwoDays') {
        Row() {
          Text('今天').fontSize(12).fontWeight(FontWeight.Medium).fontColor('#5574D3')
          Blank().layoutWeight(1)
          Text(this.kind === 'Schedule' ? '课表' : '今明').fontSize(10).fontColor('#7B8DA9')
        }.width('100%')
        Column({ space: 4 }) {
          this.line(() => this.today, '#6B87E8')
          if (this.second) { this.line(() => this.second, '#54B59E') }
          if (this.kind === 'Schedule' && this.third) { this.line(() => this.third, '#D39A61') }
        }.width('100%').padding({ left: 10, right: 10, top: 7, bottom: 7 })
          .backgroundColor('#66FFFFFF').borderRadius(15)
        if (this.kind === 'TwoDays') {
          Row() {
            Text('明天').fontSize(12).fontWeight(FontWeight.Medium).fontColor('#27867F')
            Blank().layoutWeight(1)
            Text('课表').fontSize(10).fontColor('#7B8DA9')
          }.width('100%')
          this.line(() => this.tomorrow, '#54B59E')
        }
      } else {
        Row({ space: 8 }) {
          if (this.kind !== 'Electricity') { this.metric('平均绩点', () => this.gpa, '#73FFFFFF') }
          if (this.kind === 'Overview') { this.metric('加权成绩', () => this.weighted, '#66E6F8EF') }
          if (this.kind !== 'Gpa') { this.metric('宿舍电量', () => this.electricity + ' 度', '#73E6F8EF') }
          if (this.kind === 'Overview') { this.metric('校园网费', () => this.network + ' 元', '#66FFFFFF') }
        }.width('100%')
        if (this.kind === 'Overview') {
          Divider().color('#80FFFFFF')
          Column({ space: 2 }) {
            this.line(() => this.today)
            if (this.second) { this.line(() => this.second, '#54B59E') }
          }.width('100%').padding({ left: 10, right: 10, top: 5, bottom: 5 })
            .backgroundColor('#55FFFFFF').borderRadius(14)
        }
      }
    }
    .width('100%').height('100%')
    .padding(this.kind === 'Combined' && this.compact ? { left: 8, right: 8, top: 4, bottom: 4 } : 13)
    .justifyContent(FlexAlign.Center)
    .linearGradient({ angle: 135, colors: [['#FBFFFF', 0], ['#EDFFFF', 0.55], ['#F6EEFF', 1]] })
    .onClick(() => { postCardAction(this, { action: 'router', abilityName: '__MAIN_ABILITY__' }) })
  }
}
