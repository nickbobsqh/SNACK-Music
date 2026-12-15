using System;
using System.IO;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Runtime.InteropServices;

class Player : Form {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread] static void Main(){ SetProcessDPIAware(); Application.EnableVisualStyles(); Application.Run(new Player()); }
    readonly string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SNACK Music");
    readonly WebView2 view = new WebView2 { DefaultBackgroundColor=Color.FromArgb(52,21,57) };
    readonly JavaScriptSerializer json = new JavaScriptSerializer {MaxJsonLength=int.MaxValue};
    string root; bool busy;
    protected override CreateParams CreateParams { get {var cp=base.CreateParams; cp.Style |= 0x00040000 | 0x00020000 | 0x00010000; return cp;} }
    int grip;
    readonly Timer resizeClock=new Timer{Interval=33};
    bool sizing, nativeCorners;
    Overlay overlay;
    DesktopWidget widget;
    void WidgetInput(string cmd){
        if(cmd=="open"){
            if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
            Activate();return;
        }
        if(cmd=="hide")widget.Hide();
        Send(new {widgetAction=cmd});
    }
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd,int attribute,ref int value,int size);
    protected override void OnHandleCreated(EventArgs e){
        base.OnHandleCreated(e);
        int dark=1,none=-2,round=2;
        DwmSetWindowAttribute(Handle,20,ref dark,4);
        DwmSetWindowAttribute(Handle,34,ref none,4);
        nativeCorners=DwmSetWindowAttribute(Handle,33,ref round,4)==0;
    }
    void FitView(){
        resizeClock.Stop();
        if(WindowState==FormWindowState.Minimized)return;
        var bounds=ClientRectangle;
        if(WindowState!=FormWindowState.Maximized)bounds.Inflate(-grip,-grip);
        if(view.Bounds!=bounds)view.Bounds=bounds;
    }
    void ShapeWindow(){
        if(WindowState==FormWindowState.Minimized || nativeCorners)return;
        if(WindowState==FormWindowState.Maximized){Region=null;return;}
        int d=grip*6;
        using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
            path.AddArc(0,0,d,d,180,90);
            path.AddArc(Width-d,0,d,d,270,90);
            path.AddArc(Width-d,Height-d,d,d,0,90);
            path.AddArc(0,Height-d,d,d,90,90);
            path.CloseFigure();Region=new Region(path);
        }
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x83 || m.Msg==0x85){m.Result=IntPtr.Zero;return;}
        if(m.Msg==0x86){m.LParam=new IntPtr(-1);} // Activate without repainting the stock frame.
        // Leave an exposed frame around the WebView child for native sizing.
        if(m.Msg==0x84 && WindowState==FormWindowState.Normal && grip>0){
            int packed=unchecked((int)m.LParam.ToInt64());
            var p=PointToClient(new Point((short)packed,(short)(packed>>16)));
            int c=3*grip;
            bool left=p.X<c,right=p.X>=ClientSize.Width-c,top=p.Y<c,bottom=p.Y>=ClientSize.Height-c;
            if(left||right||top||bottom){
                int hit=top?(left?13:right?14:12):bottom?(left?16:right?17:15):left?10:11;
                m.Result=(IntPtr)hit;return;
            }
        }
        base.WndProc(ref m);
    }
    Player(){
        Text="SNACK Music"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath); FormBorderStyle=FormBorderStyle.None;
        BackColor=view.DefaultBackgroundColor; StartPosition=FormStartPosition.CenterScreen;
        float scale;using(var g=CreateGraphics())scale=g.DpiX/96f;
        var area=Screen.PrimaryScreen.WorkingArea;
        grip=(int)Math.Ceiling(7*scale);
        MinimumSize=new Size((int)Math.Ceiling(344*scale)+2*grip,(int)Math.Ceiling(240*scale)+2*grip);
        Size=new Size(Math.Min(area.Width,(int)(1240*scale)),Math.Min(area.Height,(int)(810*scale)));
        MaximizedBounds=area; Controls.Add(view);
        resizeClock.Tick+=(_,__)=>FitView();
        ResizeBegin+=(_,__)=>{sizing=true;};
        Resize+=(_,__)=>{
            if(sizing){
                if(Region!=null)Region=null;
                if(!resizeClock.Enabled)resizeClock.Start();
            }else{FitView();ShapeWindow();}
        };
        ResizeEnd+=(_,__)=>{sizing=false;FitView();ShapeWindow();};
        FormClosed+=(_,__)=>{resizeClock.Dispose();overlay?.Dispose();widget?.Dispose();};
        FitView();ShapeWindow();
        Shown+=async (_,__)=>{
            try{
                Directory.CreateDirectory(data);
                // Chromium otherwise treats separate file: songs as cross-origin for captureStream.
                var options=new CoreWebView2EnvironmentOptions("--allow-file-access-from-files");
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"Browser"),options);
                await view.EnsureCoreWebView2Async(env);var core=view.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled=false;core.Settings.IsNonClientRegionSupportEnabled=true;
                core.Settings.AreBrowserAcceleratorKeysEnabled=false;core.Settings.IsZoomControlEnabled=false;
                core.Settings.AreDevToolsEnabled=false; core.Settings.IsStatusBarEnabled=false;
                var page=new Uri(Path.Combine(Application.StartupPath,"ui","index.html"));
                core.NavigationStarting+=(s,e)=>{if(new Uri(e.Uri)!=page)e.Cancel=true;};
                core.NewWindowRequested+=(s,e)=>e.Handled=true;
                core.WebMessageReceived+=(s,e)=>{if(new Uri(e.Source)==page)Command(e.TryGetWebMessageAsString());};
                view.Source=page;
            }catch(Exception e){MessageBox.Show("SNACK Music needs the Microsoft Edge WebView2 Runtime.\n"+e.Message,Text);Close();}
        };
    }
    void Send(object msg){if(!IsDisposed && !view.IsDisposed)view.CoreWebView2.PostWebMessageAsJson(json.Serialize(msg));}
    async void Command(string cmd){
        bool started=false;
        try{
            if(cmd=="close"){Close();return;}
            if(cmd=="min"){WindowState=FormWindowState.Minimized;return;}
            if(cmd=="max"){MaximizedBounds=Screen.FromControl(this).WorkingArea;WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;return;}
            if(cmd=="widgetOn"){
                if(widget==null){
                    widget=new DesktopWidget(data,Screen.FromControl(this).WorkingArea);
                    widget.Input+=WidgetInput;
                    try{await widget.Start(view.CoreWebView2.Environment);}
                    catch{widget.Dispose();widget=null;Send(new {widgetAction="hide"});throw;}
                }else{widget.Show();widget.Activate();WidgetInput("ready");}
                return;
            }
            if(cmd=="widgetOff"){widget?.Hide();return;}
            if(cmd.StartsWith("widget:")){widget?.UpdateState(cmd.Substring(7));return;}
            if(cmd=="overlayOff"){overlay?.Hide();return;}
            if(cmd.StartsWith("track:")){
                var fields=json.Deserialize<string[]>(cmd.Substring(6));
                if(overlay==null){
                    overlay=new Overlay();
                    overlay.Dismiss+=()=>{overlay.Hide();Send(new {overlayClosed=true});};
                }
                overlay.Track(fields,Screen.FromControl(this).WorkingArea);
                return;
            }
            if(cmd.StartsWith("wave:")){overlay?.Wave(cmd.Substring(5));return;}
            if(busy)return;
            string config=Path.Combine(data,"folder.txt");
            if(cmd=="ready" && File.Exists(config))root=File.ReadAllText(config);
            if(cmd=="choose")using(var dlg=new FolderBrowserDialog{Description="Select your music folder (including subfolders)",SelectedPath=root??Environment.GetFolderPath(Environment.SpecialFolder.MyMusic),ShowNewFolderButton=false}){
                if(dlg.ShowDialog(this)!=DialogResult.OK)return;
                root=dlg.SelectedPath;File.WriteAllText(config,root);
            }
            if(root==null)return;
            if(!Directory.Exists(root)){Send(new {error="Folder unavailable. Reconnect the drive or choose another folder."});return;}
            busy=started=true;Send(new {scanning=true,folder=root});
            var progress=new Progress<object>(Send);
            await Task.Run(()=>Scan(root,progress));Send(new {done=true});
        }catch(Exception ex){Send(new {error=ex.Message});}finally{if(started)busy=false;}
    }
    static void Scan(string path,IProgress<object> progress){
        var stack=new Stack<string>();stack.Push(path);var batch=new List<object>();int skipped=0;
        var extensions=new HashSet<string>(".mp3 .wav .m4a .aac .ogg .oga .opus .flac .webm".Split(' '),StringComparer.OrdinalIgnoreCase);
        while(stack.Count>0){
            try{
                var dir=new DirectoryInfo(stack.Pop());
                foreach(var d in dir.GetDirectories())if(!d.Attributes.HasFlag(FileAttributes.ReparsePoint))stack.Push(d.FullName);
                string art=new[]{"cover.jpg","folder.jpg","cover.png","folder.png"}.Select(n=>Path.Combine(dir.FullName,n)).FirstOrDefault(File.Exists);
                foreach(var f in dir.GetFiles()){
                    if(!extensions.Contains(f.Extension)||f.Attributes.HasFlag(FileAttributes.ReparsePoint))continue;
                    string title=Path.GetFileNameWithoutExtension(f.Name),artist="Unknown artist",album="Unknown album",cover=art==null?null:new Uri(art).AbsoluteUri;
                    double duration=0;uint track=0;
                    try{using(var t=TagLib.File.Create(f.FullName)){
                        if(!string.IsNullOrWhiteSpace(t.Tag.Title))title=t.Tag.Title;
                        artist=t.Tag.FirstPerformer??t.Tag.FirstAlbumArtist??artist;album=t.Tag.Album??album;track=t.Tag.Track;duration=t.Properties.Duration.TotalSeconds;
                        var pic=t.Tag.Pictures.FirstOrDefault();
                        if(pic!=null && pic.Data.Count<16000000)using(var stream=new MemoryStream(pic.Data.Data))using(var img=Image.FromStream(stream)){
                            double ratio=Math.Min(1,420d/Math.Max(img.Width,img.Height));
                            using(var scaled=new Bitmap(img,Math.Max(1,(int)(img.Width*ratio)),Math.Max(1,(int)(img.Height*ratio))))using(var buffer=new MemoryStream()){
                                scaled.Save(buffer,System.Drawing.Imaging.ImageFormat.Jpeg);cover="data:image/jpeg;base64,"+Convert.ToBase64String(buffer.ToArray());
                            }
                        }
                    }}catch(Exception){/* Keep files whose tags are missing or damaged. */}
                    batch.Add(new {id=new Uri(f.FullName).AbsoluteUri,title,artist,album,track,duration,cover,added=f.LastWriteTimeUtc.Ticks/10000,format=f.Extension.Substring(1).ToUpperInvariant()});
                    if(batch.Count==40){progress.Report(new {batch});batch=new List<object>();}
                }
            }catch(Exception){skipped++;}
        }
        if(batch.Count>0)progress.Report(new {batch});
        if(skipped>0)progress.Report(new {warning=skipped+" folders could not be fully read."});
    }
}
