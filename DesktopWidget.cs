using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// An unowned window: independent of player minimization, but not always on top.
sealed class DesktopWidget : Form {
    readonly WebView2 browser=new WebView2 {Dock=DockStyle.Fill,DefaultBackgroundColor=Color.FromArgb(52,21,57)};
    readonly string position;
    bool ready;
    public event Action<string> Input;
    public DesktopWidget(string data, Rectangle area){
        Text="SNACK Music widget";FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;
        StartPosition=FormStartPosition.Manual;BackColor=browser.DefaultBackgroundColor;
        float s;using(var g=CreateGraphics())s=g.DpiX/96f;
        ClientSize=new Size((int)Math.Ceiling(344*s),(int)Math.Ceiling(184*s));
        using(var path=new GraphicsPath()){
            float d=44*s;
            path.AddArc(0,0,d,d,180,90);path.AddArc(Width-d,0,d,d,270,90);
            path.AddArc(Width-d,Height-d,d,d,0,90);path.AddArc(0,Height-d,d,d,90,90);
            path.CloseFigure();Region=new Region(path);
        }
        position=Path.Combine(data,"widget-position.txt");
        Location=new Point(area.Right-Width-24,area.Bottom-Height-24);
        try{
            var p=File.ReadAllLines(position);
            if(p.Length==2 && int.TryParse(p[0],out int x) && int.TryParse(p[1],out int y)){
                var rect=new Rectangle(x,y,Width,Height);
                if(Screen.FromRectangle(rect).WorkingArea.Contains(rect))Location=rect.Location;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
        ResizeEnd+=(_,__)=>{
            try{File.WriteAllLines(position,new[]{Left.ToString(),Top.ToString()});}
            catch(IOException){}catch(UnauthorizedAccessException){}
        };
        FormClosing+=(_,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Input?.Invoke("hide");}};
        Controls.Add(browser);
    }
    public async System.Threading.Tasks.Task Start(CoreWebView2Environment env){
        Show();await browser.EnsureCoreWebView2Async(env);if(IsDisposed)return;
        var core=browser.CoreWebView2;
        core.Settings.IsNonClientRegionSupportEnabled=true;
        core.Settings.AreDefaultContextMenusEnabled=core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreBrowserAcceleratorKeysEnabled=core.Settings.IsZoomControlEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        var page=new Uri(Path.Combine(Application.StartupPath,"ui","widget.html"));
        core.NavigationStarting+=(_,e)=>{if(new Uri(e.Uri)!=page)e.Cancel=true;else ready=false;};
        core.NewWindowRequested+=(_,e)=>e.Handled=true;
        core.WebMessageReceived+=(_,e)=>{
            if(new Uri(e.Source)!=page)return;
            var cmd=e.TryGetWebMessageAsString();if(cmd=="ready")ready=true;
            Input?.Invoke(cmd);
        };
        browser.Source=page;
    }
    public void UpdateState(string payload){if(ready && Visible)browser.CoreWebView2.PostWebMessageAsJson(payload);}
}
