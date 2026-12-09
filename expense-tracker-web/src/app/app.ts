import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SplashIntroComponent } from './splash-intro.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, SplashIntroComponent],
  template: `
    <app-splash-intro />
    <router-outlet />
  `
})
export class App {}
