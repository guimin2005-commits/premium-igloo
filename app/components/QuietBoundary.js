"use client";

import { Component } from "react";

// 📌 곁 기능이 터져도 페이지 전체가 멈추지 않게(2026-11-07 — PC LEVEL 바탕으로 늘 떠 있는 항해 창이 이상한 응답에 터지면 LEVEL 이 「This page couldn't load」로 멈췄다).
//    안쪽에서 오류가 나면 그 자리만 비우고(null) 콘솔에 남긴다
export default class QuietBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error(`[${this.props.name || "boundary"}]`, err);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
